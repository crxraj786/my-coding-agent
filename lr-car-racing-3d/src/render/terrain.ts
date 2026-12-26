/** Pure terrain height field: no rendering dependencies, so it can be tested. */
import { lerp, smoothstep } from '../core/math';
import type { Track } from '../track/track';
import { mixedBiome } from './biomes';

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  cx: number;
  cz: number;
}

export function trackBounds(track: Track): Bounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < track.count; i++) {
    minX = Math.min(minX, track.px[i]!);
    maxX = Math.max(maxX, track.px[i]!);
    minZ = Math.min(minZ, track.pz[i]!);
    maxZ = Math.max(maxZ, track.pz[i]!);
  }
  return { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
}

/** Spatial hash of centre-line samples for fast "how far is the road" queries. */
export class RoadIndex {
  private static readonly CELL = 32;
  private readonly cells = new Map<string, number[]>();

  constructor(private readonly track: Track) {
    for (let i = 0; i < track.count; i++) {
      const key = this.key(Math.floor(track.px[i]! / RoadIndex.CELL), Math.floor(track.pz[i]! / RoadIndex.CELL));
      (this.cells.get(key) ?? this.cells.set(key, []).get(key)!).push(i);
    }
  }

  private key(x: number, z: number): string {
    return `${x},${z}`;
  }

  /** Nearest distance and height within `reach`, plus the lowest road height within `near`. */
  query(x: number, z: number, near: number, reach: number): { dist: number; y: number; minY: number } {
    const c = RoadIndex.CELL;
    const rings = Math.ceil(reach / c);
    const gx = Math.floor(x / c);
    const gz = Math.floor(z / c);
    let dist = Infinity;
    let y = 0;
    let minY = Infinity;
    for (let dx = -rings; dx <= rings; dx++) {
      for (let dz = -rings; dz <= rings; dz++) {
        for (const i of this.cells.get(this.key(gx + dx, gz + dz)) ?? []) {
          const d = Math.hypot(this.track.px[i]! - x, this.track.pz[i]! - z);
          if (d < dist) {
            dist = d;
            y = this.track.py[i]!;
          }
          if (d < near) minY = Math.min(minY, this.track.py[i]!);
        }
      }
    }
    return { dist, y, minY };
  }

  distance(x: number, z: number): number {
    return this.query(x, z, 0, 96).dist;
  }
}

export const wave = (x: number, z: number): number =>
  Math.sin(x * 0.011 + 1.7) * Math.cos(z * 0.014 - 0.6) * 0.6 +
  Math.sin(x * 0.029 + z * 0.023) * 0.28 +
  Math.cos(x * 0.061 - z * 0.047 + 2.1) * 0.12;

function themeHeight(track: Track, bounds: Bounds, x: number, z: number, dist: number): number {
  const away = smoothstep(30, 220, dist);
  switch (track.config.theme) {
    case 'city':
      return -0.45;
    case 'coastal': {
      const shore = bounds.minX - 45 + wave(x * 3, z * 2) * 14;
      if (x < shore) return lerp(0.6, -6, smoothstep(0, 26, shore - x));
      return 0.6 + Math.max(0, wave(x, z) + 0.35) * 16 * away;
    }
    case 'desert':
      return Math.max(-0.5, wave(x * 1.3, z * 1.1) * 9 + 3) * (0.25 + away) - 0.4;
    case 'alpine':
      return Math.max(-1, wave(x, z) * 14 + 6) * (0.4 + away * 1.6) - 0.5;
    case 'airport':
      return -0.45;
    case 'mixed': {
      const biome = mixedBiome(bounds, x, z);
      if (biome === 'mountain') return Math.max(-1, wave(x, z) * 14 + 6) * (0.4 + away * 1.6) - 0.5;
      if (biome === 'desert') return Math.max(-0.5, wave(x * 1.3, z * 1.1) * 9 + 3) * (0.25 + away) - 0.4;
      return Math.max(-0.5, wave(x, z) * 4 + 1.2) * (0.5 + away) - 0.4;
    }
  }
}

export interface HeightField {
  nx: number;
  nz: number;
  x0: number;
  z0: number;
  cell: number;
  heights: Float32Array;
}

export function computeHeightField(track: Track, bounds: Bounds, roads: RoadIndex): HeightField {
  const margin = 340;
  const width = bounds.maxX - bounds.minX + margin * 2;
  const depth = bounds.maxZ - bounds.minZ + margin * 2;
  const cell = Math.max(8, Math.max(width, depth) / 150);
  const nx = Math.ceil(width / cell) + 1;
  const nz = Math.ceil(depth / cell) + 1;
  const x0 = bounds.minX - margin;
  const z0 = bounds.minZ - margin;
  const heights = new Float32Array(nx * nz);
  // Every vertex that can touch a triangle under the road is forced below it.
  const near = track.halfWidth + track.config.runoff + cell * 1.5;

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = x0 + ix * cell;
      const z = z0 + iz * cell;
      const q = roads.query(x, z, near, near + 90);
      let h: number;
      if (q.minY !== Infinity) h = q.minY - 0.4;
      else {
        const base = themeHeight(track, bounds, x, z, Math.min(q.dist, 260));
        h = q.dist === Infinity ? base : lerp(q.y - 0.4, base, smoothstep(near, near + 70, q.dist));
      }
      heights[iz * nx + ix] = h;
    }
  }
  return { nx, nz, x0, z0, cell, heights };
}

/** Height of the rendered terrain surface (same triangle split as the mesh). */
export function heightAt(field: HeightField, x: number, z: number): number {
  const { nx, nz, x0, z0, cell, heights } = field;
  const fx = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell));
  const fz = Math.max(0, Math.min(nz - 1.001, (z - z0) / cell));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const h = (a: number, b: number) => heights[b * nx + a]!;
  if (tx + tz <= 1) return h(ix, iz) + (h(ix + 1, iz) - h(ix, iz)) * tx + (h(ix, iz + 1) - h(ix, iz)) * tz;
  return h(ix + 1, iz + 1) + (h(ix, iz + 1) - h(ix + 1, iz + 1)) * (1 - tx) + (h(ix + 1, iz) - h(ix + 1, iz + 1)) * (1 - tz);
}
