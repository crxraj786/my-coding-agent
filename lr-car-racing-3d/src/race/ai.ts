import type { DifficultyProfile } from '../config/difficulty';
import { clamp, damp, mod, wrapDelta } from '../core/math';
import type { SpeedProfile } from '../track/racingLine';
import type { Track } from '../track/track';
import { WHEELBASE, neutralInput, type DriverInput, type Vehicle } from '../vehicle/physics';

export interface AIContext {
  others: ReadonlyArray<Vehicle>;
  /** Unwrapped progress of this car and of the player, for gentle pacing. */
  ownProgress: number;
  playerProgress: number | null;
  dt: number;
}

export interface AICommand {
  input: DriverInput;
  requestReset: boolean;
}

/** Follows a racing line with the same physics and rules as the player. */
export class AIDriver {
  private offset = 0;
  private stuck = 0;
  private reversing = 0;
  private backwards = 0;
  private wasCorner = false;
  private mistakeSpeed = 1;
  private mistakeLine = 0;
  private nitroHold = false;

  constructor(
    private readonly track: Track,
    private readonly line: Float64Array,
    private readonly profile: SpeedProfile,
    private readonly difficulty: DifficultyProfile,
    private readonly rng: () => number,
    /** Personal lane bias so the field does not drive in one queue. */
    private readonly bias = 0,
  ) {}

  update(car: Vehicle, ctx: AIContext): AICommand {
    const track = this.track;
    const input = neutralInput();
    const u = car.u;
    const idx = car.trackIndex;
    const ds = track.spacing;
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);

    // Occasional, small mistakes on corner entry (never impossible behaviour).
    const ahead = mod(idx + Math.round(40 / ds), track.count);
    const corner = Math.abs(track.curvature[ahead]!) > 1 / 110;
    if (corner && !this.wasCorner) {
      if (this.rng() < this.difficulty.errorRate) {
        this.mistakeSpeed = 1.08;
        this.mistakeLine = (this.rng() - 0.5) * 2 * this.difficulty.errorSize;
      } else {
        this.mistakeSpeed = 1;
        this.mistakeLine = 0;
      }
    }
    this.wasCorner = corner;

    // Traffic: pull out to pass, never squeeze a car that is alongside.
    let offsetTarget = this.bias;
    let followSpeed = Infinity;
    let minD = -Infinity;
    let maxD = Infinity;
    const lineD = this.line[idx]!;
    const edge = track.halfWidth - 1.3;
    for (const other of ctx.others) {
      if (other === car) continue;
      const rel = wrapDelta(other.s - car.s, track.length);
      const side = car.d - other.d;
      if (Math.abs(rel) < 6.5 && Math.abs(side) < 5) {
        if (side >= 0) minD = Math.max(minD, other.d + 2.8);
        else maxD = Math.min(maxD, other.d - 2.8);
      } else if (rel >= 6.5 && rel < this.difficulty.overtakeRange + u * 0.2 && Math.abs(side) < 3.2) {
        if (u > other.u - 3) {
          let target = other.d >= car.d ? other.d - 3.6 : other.d + 3.6;
          if (Math.abs(target) > edge) target = other.d >= 0 ? other.d - 3.6 : other.d + 3.6;
          offsetTarget = clamp(target, -edge, edge) - lineD;
        }
        if (Math.abs(side) < 2.3) followSpeed = Math.min(followSpeed, other.u + Math.max(0, rel - 7) * 0.8 + 1);
      }
    }
    this.offset = damp(this.offset, offsetTarget, 2.5, ctx.dt);

    // Pure-pursuit steering toward a look-ahead point.
    const constrained = minD > -Infinity || maxD < Infinity;
    const lookahead = clamp(6 + u * 0.36, 8, 34) * (constrained ? 0.75 : 1);
    const ti = mod(idx + Math.round(lookahead / ds), track.count);
    const limit = track.halfWidth - 1.2;
    let lateral = clamp(this.line[ti]! + this.offset + this.mistakeLine, -limit, limit);
    lateral = clamp(Math.max(minD, Math.min(maxD, lateral)), -limit, limit);
    const tx = track.px[ti]! + track.rx[ti]! * lateral - car.x;
    const tz = track.pz[ti]! + track.rz[ti]! * lateral - car.z;
    const fwd = tx * fx + tz * fz;
    const rgt = tx * -fz + tz * fx;
    const curvature = (2 * rgt) / Math.max(1, fwd * fwd + rgt * rgt);
    const lock = car.spec.maxSteer / (1 + (Math.abs(u) / car.spec.steerSpeedRef) ** 2);
    input.steer = clamp(Math.atan(curvature * WHEELBASE) / lock, -1, 1);
    if (fwd < 0) input.steer = rgt >= 0 ? 1 : -1;

    // Speed control from the pre-computed profile.
    let pace = this.mistakeSpeed;
    if (ctx.playerProgress !== null) {
      pace *= 1 + clamp((ctx.playerProgress - ctx.ownProgress) / 300, -1, 1) * this.difficulty.rubberBand;
    }
    const si = mod(idx + Math.round((u * 0.25) / ds), track.count);
    // Off the ideal line a corner is tighter or slippier: carry less speed there.
    if (Math.abs(track.curvature[ti]!) > 1 / 160) {
      pace *= 1 - Math.min(0.14, Math.abs(lateral - this.line[ti]!) * 0.02);
    }
    let target = Math.min(this.profile.speed[si]! * pace, followSpeed);
    if (Math.abs(car.d) > track.halfWidth + 0.5) target = Math.min(target, 26);
    if (u < target - 0.5) {
      input.throttle = clamp(0.35 + (target - u) / 3, 0, this.difficulty.throttle);
    } else if (u > target + 0.8) {
      input.brake = clamp((u - target) / 4, 0, 1);
    } else {
      input.throttle = 0.35 * this.difficulty.throttle;
    }
    // Feed power in gently while steering hard in cars that can slide under throttle.
    const slide = car.spec.powerOversteer * Math.max(0, Math.abs(input.steer) - 0.3) * 2.5;
    if (slide > 0) input.throttle *= Math.max(0.35, 1 - slide);

    // Nitro on long straights.
    if (this.difficulty.useNitro) {
      const far = this.profile.speed[mod(idx + Math.round(70 / ds), track.count)]!;
      const far2 = this.profile.speed[mod(idx + Math.round(130 / ds), track.count)]!;
      const straight = far > u + 6 && far2 > u + 6 && Math.abs(input.steer) < 0.25 && input.brake === 0;
      if (straight && car.nitro > 0.75) this.nitroHold = true;
      if (!straight || car.nitro < 0.2) this.nitroHold = false;
      input.nitro = this.nitroHold;
    }

    // Recovery: reverse out if stuck, ask for a respawn if that fails.
    let requestReset = false;
    if (this.reversing > 0) {
      this.reversing -= ctx.dt;
      input.throttle = 0;
      input.brake = 1;
      input.nitro = false;
      input.steer = -Math.sign(rgt || 1);
    }
    if (Math.abs(u) < 2.5) this.stuck += ctx.dt;
    else this.stuck = Math.max(0, this.stuck - ctx.dt * 2);
    if (this.stuck > 1.6 && this.reversing <= 0) this.reversing = 1.4;
    if (this.stuck > 6) {
      requestReset = true;
      this.stuck = 0;
      this.reversing = 0;
    }
    const facing = fx * track.tx[idx]! + fz * track.tz[idx]!;
    this.backwards = facing < -0.2 ? this.backwards + ctx.dt : 0;
    if (this.backwards > 2.5) {
      requestReset = true;
      this.backwards = 0;
    }
    return { input, requestReset };
  }
}
