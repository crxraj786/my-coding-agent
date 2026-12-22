import { clamp } from '../core/math';
import type { Vehicle } from '../vehicle/physics';

export interface CrashEvent {
  type: 'crash';
  a: number;
  b: number;
  speed: number;
  x: number;
  y: number;
  z: number;
}

const OFFSET = 1.15;
const RADIUS = 1.02;

/** Two-circle car bodies with impulse response; stable and free of tunnelling at racing speeds. */
export function resolveCarCollisions(cars: Vehicle[], ghost: ReadonlyArray<boolean>, events: CrashEvent[]): number[] {
  const touched: number[] = [];
  for (let i = 0; i < cars.length; i++) {
    if (ghost[i]) continue;
    const a = cars[i]!;
    for (let j = i + 1; j < cars.length; j++) {
      if (ghost[j]) continue;
      const b = cars[j]!;
      if ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 > 36 || Math.abs(b.y - a.y) > 3) continue;
      let deepest = 0;
      let nx = 0;
      let nz = 0;
      let cx = 0;
      let cz = 0;
      for (const oa of [OFFSET, -OFFSET]) {
        const ax = a.x + Math.sin(a.yaw) * oa;
        const az = a.z + Math.cos(a.yaw) * oa;
        for (const ob of [OFFSET, -OFFSET]) {
          const bx = b.x + Math.sin(b.yaw) * ob;
          const bz = b.z + Math.cos(b.yaw) * ob;
          const dx = bx - ax;
          const dz = bz - az;
          const dist = Math.hypot(dx, dz);
          const overlap = RADIUS * 2 - dist;
          if (overlap > deepest) {
            deepest = overlap;
            nx = dist > 1e-4 ? dx / dist : -Math.cos(a.yaw);
            nz = dist > 1e-4 ? dz / dist : Math.sin(a.yaw);
            cx = (ax + bx) / 2;
            cz = (az + bz) / 2;
          }
        }
      }
      if (deepest <= 0) continue;
      const invA = 1 / a.spec.mass;
      const invB = 1 / b.spec.mass;
      const share = invA / (invA + invB);
      a.x -= nx * deepest * share;
      a.z -= nz * deepest * share;
      b.x += nx * deepest * (1 - share);
      b.z += nz * deepest * (1 - share);
      touched.push(i, j);

      const vrel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (vrel >= 0) continue;
      const jn = (-(1 + 0.25) * vrel) / (invA + invB);
      a.vx -= nx * jn * invA;
      a.vz -= nz * jn * invA;
      b.vx += nx * jn * invB;
      b.vz += nz * jn * invB;
      // A little spin from off-centre hits, clamped so it stays controllable.
      const spin = (car: Vehicle, fx: number, fz: number) => {
        const rx = cx - car.x;
        const rz = cz - car.z;
        const delta = (rz * fx - rx * fz) / (car.spec.mass * 2.3);
        car.yawRate += clamp(delta * 0.6, -0.9, 0.9);
      };
      spin(a, -nx * jn, -nz * jn);
      spin(b, nx * jn, nz * jn);
      if (-vrel > 2.5) events.push({ type: 'crash', a: i, b: j, speed: -vrel, x: cx, y: (a.y + b.y) / 2 + 0.6, z: cz });
    }
  }
  return touched;
}
