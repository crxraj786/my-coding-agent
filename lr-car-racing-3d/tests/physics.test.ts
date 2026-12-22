import { describe, expect, it } from 'vitest';
import { VEHICLES } from '../src/config/vehicles';
import { TRACKS } from '../src/config/tracks';
import { Track } from '../src/track/track';
import { buildSpec, computeStats } from '../src/vehicle/spec';
import { HALF_WIDTH, REVERSE_MAX, neutralInput } from '../src/vehicle/physics';
import { createRng } from '../src/core/math';
import { carOn, drive, provingGround } from './helpers';

const ground = provingGround();

describe('vehicle physics', () => {
  it.each(VEHICLES.map((v) => v.id))('%s reaches its rated top speed and 0-100 time', (id) => {
    const v = carOn(ground, id);
    const stats = computeStats(buildSpec(id));
    let t100 = 0;
    let maxU = 0;
    drive(v, ground, 45, { throttle: 1 }, [], (t) => {
      if (!t100 && v.u >= 100 / 3.6) t100 = t;
      maxU = Math.max(maxU, v.u);
    });
    expect(v.u * 3.6).toBeGreaterThan(stats.topSpeedKmh * 0.95);
    expect(maxU * 3.6).toBeLessThan(stats.topSpeedKmh * 1.01);
    expect(t100).toBeGreaterThan(stats.zeroTo100 * 0.85);
    expect(t100).toBeLessThan(stats.zeroTo100 * 1.2);
  });

  it.each(VEHICLES.map((v) => v.id))('%s brakes from 100 km/h close to its rated distance', (id) => {
    const v = carOn(ground, id);
    drive(v, ground, 30, { throttle: 1 }, [], () => {
      if (v.u > 100 / 3.6) v.vz *= (100 / 3.6) / v.u;
    });
    const x0 = v.x;
    const z0 = v.z;
    let dist = 0;
    drive(v, ground, 6, { brake: 1 }, [], () => {
      if (v.u > 0.1) dist = Math.hypot(v.x - x0, v.z - z0);
    });
    const rated = computeStats(buildSpec(id)).braking100m;
    expect(dist).toBeGreaterThan(rated * 0.7);
    expect(dist).toBeLessThan(rated * 1.15);
  });

  it('turns right for positive steering and left for negative steering', () => {
    for (const steer of [1, -1]) {
      const v = carOn(ground);
      drive(v, ground, 2, { throttle: 1 });
      const yaw0 = v.yaw;
      const right = { x: -Math.cos(yaw0), z: Math.sin(yaw0) };
      const start = { x: v.x, z: v.z };
      drive(v, ground, 1, { throttle: 0.5, steer });
      const lateral = (v.x - start.x) * right.x + (v.z - start.z) * right.z;
      expect(Math.sign(lateral)).toBe(steer);
    }
  });

  it('reduces maximum turn rate at high speed', () => {
    const rate = (speed: number) => {
      const v = carOn(ground);
      drive(v, ground, 20, { throttle: 1 }, [], () => {
        if (v.u > speed) {
          v.vx *= speed / v.u;
          v.vz *= speed / v.u;
        }
      });
      drive(v, ground, 0.8, { throttle: 0.3, steer: 1 });
      return Math.abs(v.yawRate);
    };
    expect(rate(20)).toBeGreaterThan(rate(55) * 1.5);
  });

  it('only engages reverse after holding brake at a standstill, and caps reverse speed', () => {
    const v = carOn(ground);
    drive(v, ground, 6, { throttle: 1 });
    drive(v, ground, 0.5, { brake: 1 });
    expect(v.reversing).toBe(false);
    drive(v, ground, 8, { brake: 1 });
    expect(v.reversing).toBe(true);
    expect(v.u).toBeLessThan(-5);
    expect(v.u).toBeGreaterThan(-REVERSE_MAX - 0.5);
    drive(v, ground, 4, { throttle: 1 });
    expect(v.reversing).toBe(false);
    expect(v.u).toBeGreaterThan(5);
  });

  it('drains nitro, locks it when empty and never stacks boosts', () => {
    const v = carOn(ground);
    drive(v, ground, 4, { throttle: 1 });
    const events = drive(v, ground, 6, { throttle: 1, nitro: true });
    expect(v.nitro).toBeLessThan(0.2);
    expect(v.nitroActive).toBe(false);
    expect(events.filter((e) => e.type === 'nitroStart')).toHaveLength(1);

    const held = carOn(ground);
    const tapped = carOn(ground);
    drive(held, ground, 4, { throttle: 1 });
    drive(tapped, ground, 4, { throttle: 1 });
    drive(held, ground, 2, { throttle: 1, nitro: true });
    for (let i = 0; i < 40; i++) drive(tapped, ground, 0.05, { throttle: 1, nitro: i % 2 === 0 });
    expect(tapped.u).toBeLessThanOrEqual(held.u + 0.01);
  });

  it('drifts with the handbrake, stays controllable and recovers', () => {
    const v = carOn(ground, 'sidewinder');
    drive(v, ground, 4, { throttle: 1 });
    let maxSlip = 0;
    drive(v, ground, 2.5, { throttle: 0.8, steer: 1, handbrake: true }, [], () => {
      maxSlip = Math.max(maxSlip, Math.abs(v.slip));
    });
    expect(maxSlip).toBeGreaterThan(0.25);
    expect(maxSlip).toBeLessThan(1.1);
    drive(v, ground, 2, { throttle: 0.6 });
    expect(Math.abs(v.slip)).toBeLessThan(0.08);
  });

  it('slows the car on grass without stopping it', () => {
    const narrow = provingGround({ halfWidth: 8, runoff: 100 });
    const road = carOn(narrow);
    const grass = carOn(narrow, 'ember', 0, 40);
    drive(road, narrow, 8, { throttle: 1 });
    drive(grass, narrow, 8, { throttle: 1 });
    expect(grass.surface).toBe('grass');
    expect(grass.u).toBeLessThan(road.u * 0.85);
    expect(grass.u).toBeGreaterThan(15);
  });

  it('cannot pass through barriers and can always reverse away', () => {
    const track = new Track(TRACKS[0]!);
    const v = carOn(track, 'seraph', 40, 0);
    drive(v, track, 3, { throttle: 1 });
    const events: ReturnType<typeof drive> = [];
    drive(v, track, 4, { throttle: 1, steer: 1 }, events, () => {
      const p = track.project(v.x, v.z, v.trackIndex);
      expect(p.d).toBeLessThan(p.wallRight - HALF_WIDTH + 0.05);
      expect(p.d).toBeGreaterThan(-p.wallLeft + HALF_WIDTH - 0.05);
    });
    expect(events.some((e) => e.type === 'wall')).toBe(true);
    drive(v, track, 3, {});
    drive(v, track, 4, { brake: 1 });
    expect(v.u).toBeLessThan(-2);
  });

  it('stays finite and on the circuit under random inputs on every track', () => {
    for (const config of TRACKS) {
      const track = new Track(config);
      const rng = createRng(7);
      const v = carOn(track, 'seraph');
      const input = neutralInput();
      for (let i = 0; i < 120 * 90; i++) {
        if (i % 60 === 0) {
          input.throttle = rng() > 0.25 ? 1 : 0;
          input.brake = rng() > 0.8 ? 1 : 0;
          input.steer = Math.round(rng() * 2 - 1);
          input.handbrake = rng() > 0.85;
          input.nitro = rng() > 0.7;
        }
        v.step(input, track, 1 / 120, []);
        if (i % 30 === 0) {
          expect(Number.isFinite(v.x + v.z + v.yaw + v.u)).toBe(true);
          expect(Math.abs(v.d)).toBeLessThanOrEqual(track.halfWidth + config.runoff);
          expect(v.speed).toBeLessThan(120);
        }
      }
    }
  });
});

describe('barrier recovery', () => {
  it.each([8, 22, 45])('peels off a wall when steering away at %i m/s', (speed) => {
    const track = provingGround();
    for (const side of [1, -1]) {
      const car = carOn(track, 'ember', 60, side * (track.wallRight[30]! - 2));
      car.vx = Math.sin(car.yaw) * speed;
      car.vz = Math.cos(car.yaw) * speed;
      drive(car, track, 1.2, { throttle: 1, steer: side * 0.6 });
      const contactD = car.d;
      drive(car, track, 2, { throttle: 1, steer: -side * 0.6 });
      expect(Math.abs(car.d)).toBeLessThan(Math.abs(contactD) - 3);
    }
  });
});
