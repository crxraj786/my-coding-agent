import type { TrackConfig } from '../src/config/tracks';
import { Track } from '../src/track/track';
import { Vehicle, neutralInput, type DriverInput, type VehicleEvent } from '../src/vehicle/physics';
import { buildSpec } from '../src/vehicle/spec';
import { emptyUpgrades } from '../src/config/upgrades';

/** A huge, wide circle: effectively an open straight for physics measurements. */
export function provingGround(overrides: Partial<TrackConfig> = {}): Track {
  const points: [number, number, number][] = [];
  const R = 3000;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    points.push([R - R * Math.cos(a), 0, R * Math.sin(a)]);
  }
  return new Track({
    id: 'harbor', name: 'Proving', theme: 'city', environment: 'test', difficulty: 1, description: '',
    halfWidth: 200, runoff: 5, runoffSurface: 'grass', defaultLaps: 1, points, ...overrides,
  });
}

export function carOn(track: Track, id = 'ember', s = 0, d = 0): Vehicle {
  const v = new Vehicle(buildSpec(id, emptyUpgrades()));
  v.place(track, s, d);
  return v;
}

export function drive(
  v: Vehicle, track: Track, seconds: number, input: Partial<DriverInput>, events: VehicleEvent[] = [],
  onStep?: (t: number) => void,
): VehicleEvent[] {
  const full = { ...neutralInput(), ...input };
  const dt = 1 / 120;
  for (let i = 0; i < Math.round(seconds * 120); i++) {
    v.step(full, track, dt, events);
    onStep?.((i + 1) * dt);
  }
  return events;
}
