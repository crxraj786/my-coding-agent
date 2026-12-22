import { G, clamp, lerp, mod } from '../core/math';
import type { VehicleSpec } from '../vehicle/spec';
import type { Track } from './track';

/**
 * Lateral offsets of a smooth, low-curvature line inside the road, found by
 * multi-resolution biharmonic relaxation.
 */
export function computeRacingLine(track: Track, margin = 1.9): Float64Array {
  const n = track.count;
  const d = new Float64Array(n);
  const limit = Math.max(0, track.halfWidth - margin);
  const px = (i: number) => track.px[i]! + track.rx[i]! * d[i]!;
  const pz = (i: number) => track.pz[i]! + track.rz[i]! * d[i]!;

  for (const stride of [24, 12, 6, 3, 1]) {
    const idx: number[] = [];
    for (let i = 0; i < n - stride / 2; i += stride) idx.push(i);
    const m = idx.length;
    const iterations = stride > 1 ? 150 : 80;
    for (let it = 0; it < iterations; it++) {
      for (let k = 0; k < m; k++) {
        const i = idx[k]!;
        const a = idx[mod(k - 2, m)]!;
        const b = idx[mod(k - 1, m)]!;
        const c = idx[mod(k + 1, m)]!;
        const e = idx[mod(k + 2, m)]!;
        const x = (-px(a) + 4 * px(b) + 4 * px(c) - px(e)) / 6;
        const z = (-pz(a) + 4 * pz(b) + 4 * pz(c) - pz(e)) / 6;
        const target = (x - track.px[i]!) * track.rx[i]! + (z - track.pz[i]!) * track.rz[i]!;
        d[i] = clamp(d[i]! + (target - d[i]!) * 0.5, -limit, limit);
      }
    }
    if (stride > 1) {
      for (let k = 0; k < m; k++) {
        const i = idx[k]!;
        const j = idx[(k + 1) % m]!;
        const gap = mod(j - i, n);
        for (let s = 1; s < gap; s++) d[mod(i + s, n)] = lerp(d[i]!, d[j]!, s / gap);
      }
    }
  }
  return d;
}

export interface SpeedProfile {
  speed: Float64Array;
  lapTime: number;
}

/** Target speed at every sample for a car with `spec` following `line`. */
export function computeSpeedProfile(
  track: Track, line: Float64Array, spec: VehicleSpec, cornerFactor: number, brakeFactor: number,
): SpeedProfile {
  const n = track.count;
  const x = new Float64Array(n);
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = track.px[i]! + track.rx[i]! * line[i]!;
    z[i] = track.pz[i]! + track.rz[i]! * line[i]!;
  }
  const step = new Float64Array(n);
  const speed = new Float64Array(n);
  const vmax = spec.topSpeed;
  // Sluggish cars turn in late, so they need more margin in corners and under braking.
  const nimble = 1 - clamp(7.5 - spec.steerResponse, 0, 2.5) * 0.06;
  for (let i = 0; i < n; i++) {
    const a = mod(i - 4, n);
    const c = mod(i + 4, n);
    const abx = x[i]! - x[a]!;
    const abz = z[i]! - z[a]!;
    const bcx = x[c]! - x[i]!;
    const bcz = z[c]! - z[i]!;
    const cax = x[c]! - x[a]!;
    const caz = z[c]! - z[a]!;
    const cross = Math.abs(abx * bcz - abz * bcx);
    const denom = Math.hypot(abx, abz) * Math.hypot(bcx, bcz) * Math.hypot(cax, caz);
    const kappa = denom > 1e-6 ? (2 * cross) / denom : 0;
    const grip = spec.grip * (track.wet[i] ? 0.8 : 1) * cornerFactor * nimble;
    let v = vmax;
    if (kappa > 1e-5) {
      for (let it = 0; it < 4; it++) {
        const lat = grip * G * (1 + spec.downforce * Math.min(1, v / vmax) ** 2);
        v = Math.min(vmax, Math.sqrt(lat / kappa));
      }
    }
    speed[i] = v;
    step[i] = Math.hypot(x[(i + 1) % n]! - x[i]!, z[(i + 1) % n]! - z[i]!);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const next = (i + 1) % n;
      const decel = spec.brakeDecel * brakeFactor * nimble * (track.wet[i] ? 0.74 : 1);
      speed[i] = Math.min(speed[i]!, Math.sqrt(speed[next]! ** 2 + 2 * decel * step[i]!));
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const prev = mod(i - 1, n);
      const v = speed[prev]!;
      const accel = Math.max(0.3, Math.min(spec.acceleration * (1 - (v / vmax) ** 2), spec.tractionMu * G));
      speed[i] = Math.min(speed[i]!, Math.sqrt(v * v + 2 * accel * step[prev]!));
    }
  }
  let lapTime = 0;
  for (let i = 0; i < n; i++) lapTime += step[i]! / Math.max(5, speed[i]!);
  return { speed, lapTime };
}
