/** Smoothed chase camera that stays inside the barriers and tunnels. */
import * as THREE from 'three';
import { clamp, damp, wrapAngle } from '../core/math';
import type { Track } from '../track/track';
import type { CameraMode } from '../save/schema';
import { TUNNEL_HEIGHT, tunnelRange } from './trackMesh';

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  /** Forward speed. */
  u: number;
  trackIndex: number;
  nitro: boolean;
}

const MODES = {
  chase: { distance: 6.9, height: 2.55, ahead: 5.5, lookHeight: 0.95, fov: 60 },
  close: { distance: 5.1, height: 1.85, ahead: 7, lookHeight: 0.85, fov: 66 },
};

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.4, 3600);
  private yaw = 0;
  private height = 0;
  private trauma = 0;
  private fovBoost = 0;
  private time = 0;
  mode: CameraMode = 'chase';
  shakeEnabled = true;
  shakeScale = 1;
  speedEffects = true;

  constructor(private readonly track: Track) {}

  shake(amount: number): void {
    if (this.shakeEnabled) this.trauma = Math.min(1, this.trauma + amount);
  }

  snap(target: CameraTarget): void {
    this.yaw = target.yaw;
    this.height = target.y;
    this.trauma = 0;
    this.fovBoost = 0;
    this.update(target, 0.001);
  }

  update(target: CameraTarget, dt: number): void {
    const mode = MODES[this.mode];
    const speed = Math.hypot(target.vx, target.vz);
    let heading = target.yaw;
    // Lean toward the direction of travel so drifts show their angle.
    if (target.u > 8) heading += clamp(wrapAngle(Math.atan2(target.vx, target.vz) - target.yaw), -0.7, 0.7) * 0.55;
    this.yaw = wrapAngle(this.yaw + wrapAngle(heading - this.yaw) * (1 - Math.exp(-7 * dt)));
    this.height = damp(this.height, target.y, 14, dt);
    this.time += dt;

    const rush = clamp(speed / 75, 0, 1);
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const distance = mode.distance + (this.speedEffects ? rush * 0.5 : 0);
    let x = target.x - fx * distance;
    let z = target.z - fz * distance;

    // Keep the lens on the road side of the barriers.
    const p = this.track.project(x, z, target.trackIndex);
    const clamped = clamp(p.d, -p.wallLeft + 0.45, p.wallRight - 0.45);
    x += p.rx * (clamped - p.d);
    z += p.rz * (clamped - p.d);
    let y = Math.max(this.height + mode.height, p.y + 0.9);
    const tunnel = tunnelRange(this.track);
    if (tunnel && p.index >= tunnel[0] - 3 && p.index <= tunnel[1] + 3) y = Math.min(y, p.y + TUNNEL_HEIGHT - 1);

    const boost = this.speedEffects ? rush * rush * 12 + (target.nitro ? 8 : 0) : 0;
    this.fovBoost = damp(this.fovBoost, boost, 4, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const jitter = this.trauma * this.trauma * 0.32 * this.shakeScale;
    this.camera.position.set(
      x + Math.sin(this.time * 53) * jitter,
      y + Math.sin(this.time * 71) * jitter,
      z + Math.sin(this.time * 61) * jitter,
    );
    this.camera.lookAt(target.x + fx * mode.ahead, this.height + mode.lookHeight, target.z + fz * mode.ahead);
    const fov = mode.fov + this.fovBoost;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}
