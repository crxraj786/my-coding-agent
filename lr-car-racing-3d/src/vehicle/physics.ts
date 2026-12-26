/**
 * Hybrid arcade-simulation vehicle model. Runs at a fixed timestep and has no
 * rendering dependencies so complete races can be simulated in tests.
 *
 * Conventions: yaw 0 faces +Z; forward = (sin yaw, cos yaw); right = (-fz, fx).
 * Positive steer input turns right, which (with +Y up) means yaw decreases.
 */
import { G, approach, clamp, clamp01, damp, lerp, smoothstep, wrapAngle } from '../core/math';
import type { SurfaceType, Track } from '../track/track';
import type { VehicleSpec } from './spec';

export const WHEELBASE = 2.65;
export const HALF_LENGTH = 2.2;
export const HALF_WIDTH = 0.98;
export const REVERSE_MAX = 13;

const AIR_DRAG = 0.0006;
const ASPHALT_ROLL = 0.012;

export interface DriverInput {
  throttle: number;
  brake: number;
  /** -1 = full left, +1 = full right. */
  steer: number;
  handbrake: boolean;
  nitro: boolean;
}

export const neutralInput = (): DriverInput => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false });

export interface Assists {
  steering: boolean;
  stability: boolean;
}

export interface SurfaceResponse {
  grip: number;
  roll: number;
  /** Speed-proportional drag (1/s). */
  drag: number;
  accel: number;
  brake: number;
  bump: number;
}

export const SURFACES: Record<SurfaceType, SurfaceResponse> = {
  asphalt: { grip: 1, roll: ASPHALT_ROLL, drag: 0, accel: 1, brake: 1, bump: 0 },
  wet: { grip: 0.8, roll: 0.013, drag: 0, accel: 0.94, brake: 0.74, bump: 0 },
  kerb: { grip: 0.93, roll: 0.02, drag: 0, accel: 0.98, brake: 0.95, bump: 0.6 },
  concrete: { grip: 0.94, roll: 0.02, drag: 0.004, accel: 0.95, brake: 0.95, bump: 0.1 },
  grass: { grip: 0.66, roll: 0.07, drag: 0.055, accel: 0.72, brake: 0.65, bump: 0.5 },
  dirt: { grip: 0.7, roll: 0.08, drag: 0.05, accel: 0.74, brake: 0.7, bump: 0.55 },
  sand: { grip: 0.62, roll: 0.12, drag: 0.06, accel: 0.66, brake: 0.75, bump: 0.45 },
};

export type VehicleEvent =
  | { type: 'wall'; speed: number; x: number; y: number; z: number; side: number }
  | { type: 'shift'; gear: number; up: boolean }
  | { type: 'nitroStart' };

const GEAR_TOPS = [0.17, 0.3, 0.44, 0.6, 0.77, 1.05] as const;

export class Vehicle {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  vx = 0;
  vz = 0;
  yawRate = 0;
  /** Smoothed steering wheel position, -1..1. */
  steer = 0;
  /** Forward and rightward speed in the car frame. */
  u = 0;
  w = 0;
  slip = 0;
  gear = 1;
  rpm = 0.2;
  reversing = false;
  driftBlend = 0;
  drifting = false;
  nitro = 1;
  nitroActive = false;
  wheelspin = false;
  surface: SurfaceType = 'asphalt';
  throttleOut = 0;
  brakeOut = 0;
  longAccel = 0;
  latAccel = 0;
  slopeForward = 0;
  trackIndex = 0;
  s = 0;
  d = 0;
  wallContact = false;

  prevX = 0;
  prevY = 0;
  prevZ = 0;
  prevYaw = 0;

  private reverseHold = 0;
  private nitroLock = false;

  constructor(
    public spec: VehicleSpec,
    public assists: Assists = { steering: true, stability: true },
  ) {}

  get speed(): number {
    return Math.hypot(this.vx, this.vz);
  }

  /** Puts the car at rest on the track (start grid, respawn). Keeps nitro charge. */
  place(track: Track, s: number, d: number): void {
    const p = track.pointAt(s, d);
    this.x = p.x;
    this.y = p.y;
    this.z = p.z;
    this.yaw = p.yaw;
    this.vx = this.vz = this.yawRate = this.steer = 0;
    this.u = this.w = this.slip = 0;
    this.gear = 1;
    this.rpm = 0.2;
    this.reversing = false;
    this.reverseHold = 0;
    this.driftBlend = 0;
    this.drifting = false;
    this.nitroActive = false;
    this.wheelspin = false;
    this.longAccel = this.latAccel = 0;
    this.wallContact = false;
    this.trackIndex = track.indexAt(s);
    const proj = track.project(this.x, this.z, this.trackIndex);
    this.trackIndex = proj.index;
    this.s = proj.s;
    this.d = proj.d;
    this.surface = track.surfaceAt(proj.index, proj.d);
    this.savePrevious();
  }

  savePrevious(): void {
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevZ = this.z;
    this.prevYaw = this.yaw;
  }

  step(input: DriverInput, track: Track, dt: number, events: VehicleEvent[]): void {
    this.savePrevious();
    const spec = this.spec;
    const surf = SURFACES[this.surface];

    let fx = Math.sin(this.yaw);
    let fz = Math.cos(this.yaw);
    let u = this.vx * fx + this.vz * fz;
    let w = this.vx * -fz + this.vz * fx;
    const startU = u;

    // Steering wheel: quick return, slightly slower application.
    const steerTarget = clamp(input.steer, -1, 1);
    const releasing = Math.abs(steerTarget) < Math.abs(this.steer) || steerTarget * this.steer < 0;
    this.steer = approach(this.steer, steerTarget, (releasing ? 10 : 6.5) * dt);

    // Brake/reverse: reverse engages only after holding brake while (almost) stopped.
    let throttle = clamp01(input.throttle);
    const brake = clamp01(input.brake);
    if (!this.reversing) {
      if (brake > 0.2 && throttle < 0.2 && u < 0.8) {
        this.reverseHold += dt;
        if (this.reverseHold > 0.3) this.reversing = true;
      } else {
        this.reverseHold = 0;
      }
    } else if (throttle > 0.2 && u > -1.5) {
      this.reversing = false;
      this.reverseHold = 0;
    }
    let drive = this.reversing ? brake : throttle;
    const stop = this.reversing ? throttle : brake;

    // Nitro: a simple held state, so repeated taps can never stack boosts.
    const canNitro = !this.reversing && u > 1 && stop < 0.5;
    if (!input.nitro && this.nitro >= 0.2) this.nitroLock = false;
    if (input.nitro && canNitro && !this.nitroActive && !this.nitroLock && this.nitro >= 0.12) {
      this.nitroActive = true;
      events.push({ type: 'nitroStart' });
    }
    if (this.nitroActive && (!input.nitro || !canNitro)) this.nitroActive = false;
    if (this.nitroActive) {
      this.nitro -= dt / spec.nitroDuration;
      if (this.nitro <= 0) {
        this.nitro = 0;
        this.nitroActive = false;
        this.nitroLock = true;
      }
      drive = 1;
    } else {
      this.nitro = Math.min(1, this.nitro + spec.nitroRegen * (this.drifting ? 3 : 1) * dt);
    }
    throttle = drive;

    // Longitudinal forces.
    const vmax = spec.topSpeed * (this.nitroActive ? 1 + spec.nitroTopBonus : 1);
    const boost = this.nitroActive ? spec.nitroAccel : 0;
    let engine = 0;
    this.wheelspin = false;
    if (!this.reversing) {
      const a0 = spec.acceleration * surf.accel + boost;
      const demand = throttle * Math.max(0, a0 * (1 - (Math.max(u, 0) / vmax) ** 2) + ASPHALT_ROLL * G + AIR_DRAG * u * u);
      const traction = spec.tractionMu * G * surf.grip + boost;
      engine = Math.min(demand, traction);
      this.wheelspin = demand > traction && throttle > 0.8 && u < 14;
    } else {
      engine = -throttle * Math.max(0, 5 * (1 - (Math.abs(Math.min(u, 0)) / REVERSE_MAX) ** 2) + ASPHALT_ROLL * G);
    }
    u += engine * dt;
    const resist = surf.roll * G + surf.drag * Math.abs(u) + AIR_DRAG * u * u;
    u = approach(u, 0, resist * dt);
    const brakeDecel = stop * spec.brakeDecel * surf.brake;
    if (stop > 0) u = approach(u, 0, brakeDecel * dt);
    if (input.handbrake && Math.abs(u) > 0) u = approach(u, 0, 2.5 * dt);
    u -= G * this.slopeForward * 0.6 * dt;
    // Hold the car still on slopes when nothing is pressed.
    if (throttle === 0 && Math.abs(u) < 0.25) u = 0;

    // Drift state.
    const absU = Math.abs(u);
    this.slip = absU > 2 ? Math.atan2(w, absU) : 0;
    const wantHandbrake = input.handbrake && u > 7;
    const powerSlide =
      spec.powerOversteer * throttle * Math.max(0, Math.abs(this.steer) - 0.35) * 1.5 *
      smoothstep(9, 18, u) * (1 - smoothstep(spec.topSpeed * 0.6, spec.topSpeed * 0.9, u));
    const driftTarget = wantHandbrake ? 1 : clamp01(powerSlide);
    this.driftBlend = approach(this.driftBlend, driftTarget, (driftTarget > this.driftBlend ? 5 : 1.8) * dt);
    this.drifting = u > 8 && Math.abs(this.slip) > 0.14 && this.isOnRoad(track);

    // Grip and yaw.
    const speedRatio = clamp01(absU / spec.topSpeed);
    const mu = spec.grip * surf.grip * (1 + spec.downforce * speedRatio * speedRatio);
    const latMax = mu * G * (1 - this.driftBlend * (1 - spec.driftGrip));
    const lock = spec.maxSteer / (1 + (absU / spec.steerSpeedRef) ** 2);
    let yawTarget = -(u * Math.tan(this.steer * lock)) / WHEELBASE;
    const yawLimit = (mu * G * (1.12 + this.driftBlend * spec.driftYaw)) / Math.max(absU, 6);
    yawTarget = clamp(yawTarget, -yawLimit, yawLimit);
    if (this.driftBlend > 0) {
      const kick = -this.steer * spec.driftYaw * 1.4 * smoothstep(6, 18, absU);
      yawTarget = lerp(yawTarget, kick, this.driftBlend * 0.6);
    }
    const maxSlip = this.assists.stability ? 0.62 : 0.85;
    if (u > 5 && Math.abs(this.slip) > maxSlip) yawTarget -= Math.sign(this.slip) * (Math.abs(this.slip) - maxSlip) * 7;
    if (this.assists.stability && !input.handbrake && u > 8 && Math.abs(this.slip) > 0.2) {
      yawTarget -= Math.sign(this.slip) * (Math.abs(this.slip) - 0.2) * 2.5;
    }
    if (this.assists.steering && Math.abs(steerTarget) < 0.05 && u > 15) {
      const proj = track.project(this.x, this.z, this.trackIndex);
      const err = wrapAngle(Math.atan2(proj.tx, proj.tz) - this.yaw);
      if (Math.abs(err) < 0.4) yawTarget += err * 0.6 * smoothstep(15, 30, u);
    }
    const response = spec.steerResponse * (0.5 + 0.5 * surf.grip) * (1 - 0.3 * this.driftBlend);
    this.yawRate = damp(this.yawRate, yawTarget, response, dt);
    if (absU < 0.5) this.yawRate = damp(this.yawRate, 0, 12, dt);

    // Lateral tyre force removes side slip, limited by the friction circle.
    const longUse = Math.min(Math.abs(engine) + brakeDecel, latMax * 0.7);
    const latAvail = Math.sqrt(Math.max(0, latMax * latMax - (longUse * 0.55) ** 2));
    const latForce = clamp(-w * (10 - 5 * this.driftBlend), -latAvail, latAvail);
    w += latForce * dt;
    if (this.driftBlend > 0.1 && throttle > 0.5 && u > 5) u += Math.abs(latForce) * dt * 0.35;
    if (Math.abs(u) < 1) w = damp(w, 0, 20, dt);

    this.longAccel = damp(this.longAccel, (u - startU) / dt, 12, dt);
    this.latAccel = damp(this.latAccel, u * -this.yawRate, 12, dt);
    this.throttleOut = drive;
    this.brakeOut = stop;

    // Integrate.
    this.vx = fx * u - fz * w;
    this.vz = fz * u + fx * w;
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.constrainToTrack(track, events);

    fx = Math.sin(this.yaw);
    fz = Math.cos(this.yaw);
    this.u = this.vx * fx + this.vz * fz;
    this.w = this.vx * -fz + this.vz * fx;
    this.updateGearbox(events);

    if (!Number.isFinite(this.x + this.z + this.vx + this.vz + this.yaw + this.yawRate)) {
      // Should be impossible; recover to the last known good track position.
      this.place(track, Number.isFinite(this.s) ? this.s : 0, 0);
    }
  }

  private isOnRoad(track: Track): boolean {
    return Math.abs(this.d) <= track.halfWidth + 1.4;
  }

  /** Keeps the car inside the barriers. The barrier model matches the rendered walls. */
  constrainToTrack(track: Track, events: VehicleEvent[]): void {
    let proj = track.project(this.x, this.z, this.trackIndex);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const halfExtent =
      Math.abs(fx * proj.rx + fz * proj.rz) * HALF_LENGTH + Math.abs(-fz * proj.rx + fx * proj.rz) * HALF_WIDTH;
    const rightLimit = proj.wallRight - halfExtent;
    const leftLimit = -proj.wallLeft + halfExtent;
    let side = 0;
    if (proj.d > rightLimit) side = 1;
    else if (proj.d < leftLimit) side = -1;

    if (side !== 0) {
      const push = proj.d - (side > 0 ? rightLimit : leftLimit);
      this.x -= proj.rx * push;
      this.z -= proj.rz * push;
      const nx = proj.rx * side;
      const nz = proj.rz * side;
      const vn = this.vx * nx + this.vz * nz;
      if (vn > 0) {
        this.vx -= nx * vn * 1.18;
        this.vz -= nz * vn * 1.18;
        const scrub = 1 - clamp(vn * 0.016, 0.001, 0.3);
        this.vx *= scrub;
        this.vz *= scrub;
      }
      // Nudge the nose along the barrier so a touch never traps the car.
      const trackYaw = Math.atan2(proj.tx, proj.tz);
      const forwardOnTrack = fx * proj.tx + fz * proj.tz >= 0;
      const desired = forwardOnTrack ? trackYaw : wrapAngle(trackYaw + Math.PI);
      if (fx * nx + fz * nz > 0) {
        this.yaw = wrapAngle(this.yaw + wrapAngle(desired - this.yaw) * clamp(0.02 + Math.max(0, vn) * 0.012, 0, 0.25));
      }
      // Cancel only rotation that would drive the nose further into the barrier,
      // so steering away from a wall always works.
      if (this.yawRate * (fz * nx - fx * nz) > 0) this.yawRate *= 0.6;
      if (vn > 2.5 && !this.wallContact) {
        events.push({
          type: 'wall', speed: vn, side,
          x: this.x + nx * HALF_WIDTH, y: this.y + 0.5, z: this.z + nz * HALF_WIDTH,
        });
      }
      this.wallContact = true;
      proj = track.project(this.x, this.z, proj.index);
    } else {
      this.wallContact = false;
    }

    this.trackIndex = proj.index;
    this.s = proj.s;
    this.d = proj.d;
    this.y = proj.y;
    this.surface = track.surfaceAt(proj.index, proj.d);
    this.slopeForward = proj.slope * (Math.sin(this.yaw) * proj.tx + Math.cos(this.yaw) * proj.tz);
  }

  private updateGearbox(events: VehicleEvent[]): void {
    if (this.reversing) {
      this.gear = -1;
      this.rpm = 0.25 + 0.6 * clamp01(Math.abs(this.u) / REVERSE_MAX);
      return;
    }
    if (this.gear < 1) this.gear = 1;
    const top = this.spec.topSpeed;
    const u = Math.max(0, this.u);
    if (this.gear < 6 && u > GEAR_TOPS[this.gear - 1]! * top) {
      this.gear++;
      events.push({ type: 'shift', gear: this.gear, up: true });
    } else if (this.gear > 1 && u < GEAR_TOPS[this.gear - 2]! * top * 0.88) {
      this.gear--;
      events.push({ type: 'shift', gear: this.gear, up: false });
    }
    const low = this.gear > 1 ? GEAR_TOPS[this.gear - 2]! * top * 0.65 : 0;
    const high = GEAR_TOPS[this.gear - 1]! * top;
    this.rpm = 0.2 + 0.8 * clamp01((u - low) / (high - low));
  }
}
