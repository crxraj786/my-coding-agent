import type { RunoffSurface, TrackConfig } from '../config/tracks';
import { clamp, lerp, mod, wrapAngle } from '../core/math';

export type SurfaceType = 'asphalt' | 'wet' | 'kerb' | RunoffSurface;

export const KERB_WIDTH = 1.4;
const SAMPLE_SPACING = 2;
const CHECKPOINT_COUNT = 12;

export interface Projection {
  index: number;
  s: number;
  /** Signed lateral offset; positive is to the right of the direction of travel. */
  d: number;
  y: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  slope: number;
  wallLeft: number;
  wallRight: number;
}

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Runtime representation of a closed circuit, sampled at ~2 m spacing. */
export class Track {
  readonly config: TrackConfig;
  readonly length: number;
  readonly count: number;
  readonly spacing: number;
  readonly halfWidth: number;
  readonly px: Float64Array;
  readonly py: Float64Array;
  readonly pz: Float64Array;
  readonly tx: Float64Array;
  readonly tz: Float64Array;
  readonly rx: Float64Array;
  readonly rz: Float64Array;
  readonly curvature: Float64Array;
  readonly slope: Float64Array;
  readonly wallLeft: Float64Array;
  readonly wallRight: Float64Array;
  readonly kerb: Uint8Array;
  readonly wet: Uint8Array;
  readonly checkpoints: number[];

  constructor(config: TrackConfig) {
    this.config = config;
    this.halfWidth = config.halfWidth;

    const dense = sampleSpline(config.points, 64);
    const cumulative = new Float64Array(dense.length + 1);
    for (let i = 0; i < dense.length; i++) {
      const a = dense[i]!;
      const b = dense[(i + 1) % dense.length]!;
      cumulative[i + 1] = cumulative[i]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    }
    this.length = cumulative[dense.length]!;
    const n = Math.round(this.length / SAMPLE_SPACING);
    this.count = n;
    this.spacing = this.length / n;

    this.px = new Float64Array(n);
    this.py = new Float64Array(n);
    this.pz = new Float64Array(n);
    let seg = 0;
    for (let i = 0; i < n; i++) {
      const s = i * this.spacing;
      while (seg < dense.length - 1 && cumulative[seg + 1]! < s) seg++;
      const a = dense[seg]!;
      const b = dense[(seg + 1) % dense.length]!;
      const len = cumulative[seg + 1]! - cumulative[seg]!;
      const t = len > 0 ? (s - cumulative[seg]!) / len : 0;
      this.px[i] = lerp(a[0], b[0], t);
      this.py[i] = lerp(a[1], b[1], t);
      this.pz[i] = lerp(a[2], b[2], t);
    }

    this.tx = new Float64Array(n);
    this.tz = new Float64Array(n);
    this.rx = new Float64Array(n);
    this.rz = new Float64Array(n);
    const rawSlope = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p = mod(i - 1, n);
      const q = mod(i + 1, n);
      const dx = this.px[q]! - this.px[p]!;
      const dz = this.pz[q]! - this.pz[p]!;
      const len = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / len;
      this.tz[i] = dz / len;
      this.rx[i] = -dz / len;
      this.rz[i] = dx / len;
      rawSlope[i] = (this.py[q]! - this.py[p]!) / len;
    }
    this.slope = boxSmooth(rawSlope, 4);

    const rawCurv = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p = mod(i - 1, n);
      const q = mod(i + 1, n);
      const a = Math.atan2(this.tx[p]!, this.tz[p]!);
      const b = Math.atan2(this.tx[q]!, this.tz[q]!);
      rawCurv[i] = wrapAngle(b - a) / (2 * this.spacing);
    }
    this.curvature = boxSmooth(rawCurv, 2);

    this.kerb = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (Math.abs(this.curvature[i]!) > 1 / 130) {
        for (let k = -4; k <= 4; k++) this.kerb[mod(i + k, n)] = 1;
      }
    }

    this.wet = new Uint8Array(n);
    for (const [from, to] of config.wetSections ?? []) {
      for (let i = Math.floor(from * n); i < Math.floor(to * n); i++) this.wet[mod(i, n)] = 1;
    }

    const { left, right } = this.computeWalls();
    this.wallLeft = left;
    this.wallRight = right;

    this.checkpoints = [];
    for (let k = 1; k < CHECKPOINT_COUNT; k++) this.checkpoints.push((k * this.length) / CHECKPOINT_COUNT);
  }

  private computeWalls(): { left: Float64Array; right: Float64Array } {
    const n = this.count;
    const base = this.halfWidth + this.config.runoff;
    const minWall = this.halfWidth + KERB_WIDTH + 0.2;
    const left = new Float64Array(n).fill(base);
    const right = new Float64Array(n).fill(base);

    // Keep the inner barrier away from the centre of tight corners so the offset
    // geometry never folds over itself.
    for (let i = 0; i < n; i++) {
      let kMaxLeft = 0;
      let kMaxRight = 0;
      for (let k = -8; k <= 8; k++) {
        const c = this.curvature[mod(i + k, n)]!;
        if (c > kMaxLeft) kMaxLeft = c; // left turns: the inside is the left side
        if (-c > kMaxRight) kMaxRight = -c;
      }
      if (kMaxLeft > 0) left[i] = Math.min(left[i]!, Math.max(minWall, 1 / kMaxLeft - 4));
      if (kMaxRight > 0) right[i] = Math.min(right[i]!, Math.max(minWall, 1 / kMaxRight - 4));
    }

    // Stop barriers from crossing into a nearby part of the circuit.
    const guard = Math.ceil((base * 4) / this.spacing);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const along = Math.min(j - i, n - (j - i));
        if (along < guard) continue;
        const dx = this.px[j]! - this.px[i]!;
        const dz = this.pz[j]! - this.pz[i]!;
        const dist = Math.hypot(dx, dz);
        if (dist >= 2 * base + 1) continue;
        const limit = Math.max(minWall, dist / 2 - 0.5);
        const sideI = dx * this.rx[i]! + dz * this.rz[i]!;
        const sideJ = -dx * this.rx[j]! - dz * this.rz[j]!;
        if (sideI > 0) right[i] = Math.min(right[i]!, limit);
        else left[i] = Math.min(left[i]!, limit);
        if (sideJ > 0) right[j] = Math.min(right[j]!, limit);
        else left[j] = Math.min(left[j]!, limit);
      }
    }
    return { left: smoothWalls(left), right: smoothWalls(right) };
  }

  /** Geometry problems that would make the track unfair or broken. */
  validate(): string[] {
    const issues: string[] = [];
    let minRadius = Infinity;
    for (let i = 0; i < this.count; i++) {
      const k = Math.abs(this.curvature[i]!);
      if (k > 0) minRadius = Math.min(minRadius, 1 / k);
    }
    if (minRadius < this.halfWidth + 9) issues.push(`Corner too tight: radius ${minRadius.toFixed(1)} m`);
    const guard = Math.ceil(((this.halfWidth + this.config.runoff) * 4) / this.spacing);
    for (let i = 0; i < this.count; i += 2) {
      for (let j = i + guard; j < this.count; j += 2) {
        if (Math.min(j - i, this.count - (j - i)) < guard) continue;
        const dist = Math.hypot(this.px[j]! - this.px[i]!, this.pz[j]! - this.pz[i]!);
        if (dist < 2 * (this.halfWidth + KERB_WIDTH) + 2) {
          issues.push(`Road sections overlap near samples ${i} and ${j} (${dist.toFixed(1)} m)`);
          return issues;
        }
      }
    }
    let maxSlope = 0;
    for (let i = 0; i < this.count; i++) maxSlope = Math.max(maxSlope, Math.abs(this.slope[i]!));
    if (maxSlope > 0.14) issues.push(`Slope too steep: ${(maxSlope * 100).toFixed(1)}%`);
    return issues;
  }

  /**
   * Projects a world position onto the centre line. `hint` is the previous sample
   * index so the search stays local (and can never jump to another section).
   */
  project(x: number, z: number, hint: number): Projection {
    const n = this.count;
    let best = mod(hint, n);
    let bestD = (x - this.px[best]!) ** 2 + (z - this.pz[best]!) ** 2;
    for (let k = -30; k <= 30; k++) {
      const i = mod(hint + k, n);
      const d2 = (x - this.px[i]!) ** 2 + (z - this.pz[i]!) ** 2;
      if (d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    if (bestD > 45 * 45) best = this.nearestIndex(x, z);

    const along = (x - this.px[best]!) * this.tx[best]! + (z - this.pz[best]!) * this.tz[best]!;
    const i0 = along >= 0 ? best : mod(best - 1, n);
    const i1 = (i0 + 1) % n;
    const ex = this.px[i1]! - this.px[i0]!;
    const ez = this.pz[i1]! - this.pz[i0]!;
    const t = clamp(((x - this.px[i0]!) * ex + (z - this.pz[i0]!) * ez) / (ex * ex + ez * ez || 1), 0, 1);
    let tx = lerp(this.tx[i0]!, this.tx[i1]!, t);
    let tz = lerp(this.tz[i0]!, this.tz[i1]!, t);
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const cx = this.px[i0]! + ex * t;
    const cz = this.pz[i0]! + ez * t;
    return {
      index: best,
      s: mod((i0 + t) * this.spacing, this.length),
      d: (x - cx) * -tz + (z - cz) * tx,
      y: lerp(this.py[i0]!, this.py[i1]!, t),
      tx,
      tz,
      rx: -tz,
      rz: tx,
      slope: lerp(this.slope[i0]!, this.slope[i1]!, t),
      wallLeft: lerp(this.wallLeft[i0]!, this.wallLeft[i1]!, t),
      wallRight: lerp(this.wallRight[i0]!, this.wallRight[i1]!, t),
    };
  }

  nearestIndex(x: number, z: number): number {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.count; i++) {
      const d2 = (x - this.px[i]!) ** 2 + (z - this.pz[i]!) ** 2;
      if (d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    return best;
  }

  indexAt(s: number): number {
    return Math.floor(mod(s, this.length) / this.spacing) % this.count;
  }

  /** World position at distance `s` along the lap and lateral offset `d`. */
  pointAt(s: number, d = 0): TrackPoint {
    const f = mod(s, this.length) / this.spacing;
    const i0 = Math.floor(f) % this.count;
    const i1 = (i0 + 1) % this.count;
    const t = f - Math.floor(f);
    const tx = lerp(this.tx[i0]!, this.tx[i1]!, t);
    const tz = lerp(this.tz[i0]!, this.tz[i1]!, t);
    const len = Math.hypot(tx, tz) || 1;
    return {
      x: lerp(this.px[i0]!, this.px[i1]!, t) + (-tz / len) * d,
      y: lerp(this.py[i0]!, this.py[i1]!, t),
      z: lerp(this.pz[i0]!, this.pz[i1]!, t) + (tx / len) * d,
      yaw: Math.atan2(tx, tz),
    };
  }

  surfaceAt(index: number, d: number): SurfaceType {
    const ad = Math.abs(d);
    if (ad <= this.halfWidth) return this.wet[index] ? 'wet' : 'asphalt';
    if (this.kerb[index] && ad <= this.halfWidth + KERB_WIDTH) return 'kerb';
    return this.config.runoffSurface;
  }

  /** Starting grid behind the line; slot 0 is pole position. */
  gridSlot(slot: number): { s: number; d: number } {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    return { s: mod(-(9 + row * 9 + col * 4.5), this.length), d: col === 0 ? -3.2 : 3.2 };
  }
}

function boxSmooth(src: Float64Array, radius: number): Float64Array {
  const n = src.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -radius; k <= radius; k++) sum += src[mod(i + k, n)]!;
    out[i] = sum / (radius * 2 + 1);
  }
  return out;
}

/** Min filter followed by averaging: smooth barriers that never exceed the limit by much. */
function smoothWalls(w: Float64Array): Float64Array {
  const n = w.length;
  const minned = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let m = Infinity;
    for (let k = -5; k <= 5; k++) m = Math.min(m, w[mod(i + k, n)]!);
    minned[i] = m;
  }
  return boxSmooth(minned, 5);
}

type Vec3 = readonly [number, number, number];

/** Closed centripetal Catmull-Rom spline (no cusps or self-loops within a segment). */
function sampleSpline(points: ReadonlyArray<Vec3>, perSegment: number): Vec3[] {
  const n = points.length;
  const out: Vec3[] = [];
  const knot = (t: number, a: Vec3, b: Vec3) => t + Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
  const mix = (a: Vec3, b: Vec3, ta: number, tb: number, t: number): Vec3 => {
    const u = (tb - t) / (tb - ta);
    const v = (t - ta) / (tb - ta);
    return [a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v];
  };
  for (let i = 0; i < n; i++) {
    const p0 = points[mod(i - 1, n)]!;
    const p1 = points[i]!;
    const p2 = points[(i + 1) % n]!;
    const p3 = points[(i + 2) % n]!;
    const t0 = 0;
    const t1 = knot(t0, p0, p1);
    const t2 = knot(t1, p1, p2);
    const t3 = knot(t2, p2, p3);
    for (let k = 0; k < perSegment; k++) {
      const t = lerp(t1, t2, k / perSegment);
      const a1 = mix(p0, p1, t0, t1, t);
      const a2 = mix(p1, p2, t1, t2, t);
      const a3 = mix(p2, p3, t2, t3, t);
      const b1 = mix(a1, a2, t0, t2, t);
      const b2 = mix(a2, a3, t1, t3, t);
      out.push(mix(b1, b2, t1, t2, t));
    }
  }
  return out;
}
