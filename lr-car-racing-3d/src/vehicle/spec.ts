import { getVehicle, type VehicleConfig } from '../config/vehicles';
import { UPGRADE_BONUS, emptyUpgrades, type UpgradeLevels } from '../config/upgrades';
import { G } from '../core/math';

/** Effective physical parameters of a car after upgrades. */
export type VehicleSpec = Pick<
  VehicleConfig,
  | 'mass' | 'topSpeed' | 'acceleration' | 'brakeDecel' | 'grip' | 'downforce' | 'steerResponse'
  | 'maxSteer' | 'steerSpeedRef' | 'tractionMu' | 'driftGrip' | 'driftYaw' | 'powerOversteer'
  | 'nitroAccel' | 'nitroTopBonus' | 'nitroDuration' | 'nitroRegen'
>;

export function buildSpec(config: VehicleConfig | string, levels: UpgradeLevels = emptyUpgrades()): VehicleSpec {
  const c = typeof config === 'string' ? getVehicle(config) : config;
  const b = (lvl: number) => UPGRADE_BONUS[Math.max(0, Math.min(5, Math.floor(lvl)))]!;
  const engine = b(levels.engine);
  const tyres = b(levels.tyres);
  const brakes = b(levels.brakes);
  const nitro = b(levels.nitro);
  const weight = b(levels.weight);
  // Weight reduction helps acceleration, braking and turn-in a little.
  const lightness = 1 + weight * 0.35;
  return {
    mass: c.mass * (1 - weight * 0.9),
    topSpeed: c.topSpeed * (1 + engine * 0.45),
    acceleration: c.acceleration * (1 + engine * 1.1) * lightness,
    brakeDecel: c.brakeDecel * (1 + brakes * 1.4) * (1 + weight * 0.2),
    grip: c.grip * (1 + tyres * 0.85),
    downforce: c.downforce,
    steerResponse: c.steerResponse * (1 + weight * 0.5 + tyres * 0.3),
    maxSteer: c.maxSteer,
    steerSpeedRef: c.steerSpeedRef * (1 + tyres * 0.3),
    tractionMu: c.tractionMu * (1 + tyres * 0.9),
    driftGrip: c.driftGrip,
    driftYaw: c.driftYaw,
    powerOversteer: c.powerOversteer,
    nitroAccel: c.nitroAccel * (1 + nitro * 1.3),
    nitroTopBonus: c.nitroTopBonus * (1 + nitro * 0.8),
    nitroDuration: c.nitroDuration * (1 + nitro * 2),
    nitroRegen: c.nitroRegen * (1 + nitro),
  };
}

export interface VehicleStats {
  topSpeedKmh: number;
  zeroTo100: number;
  braking100m: number;
  gripG: number;
  /** 0..10 steering response rating derived from yaw response and steering lock. */
  response: number;
  nitroSeconds: number;
  massKg: number;
}

export function computeStats(spec: VehicleSpec): VehicleStats {
  let v = 0;
  let t = 0;
  const dt = 0.005;
  while (v < 100 / 3.6 && t < 30) {
    const a = Math.min(spec.acceleration * (1 - (v / spec.topSpeed) ** 2), spec.tractionMu * G);
    v += a * dt;
    t += dt;
  }
  const v100 = 100 / 3.6;
  return {
    topSpeedKmh: Math.round(spec.topSpeed * 3.6),
    zeroTo100: Math.round(t * 100) / 100,
    braking100m: Math.round(((v100 * v100) / (2 * spec.brakeDecel)) * 10) / 10,
    gripG: Math.round(spec.grip * 100) / 100,
    response: Math.round(Math.min(10, (spec.steerResponse * spec.maxSteer) / 0.62) * 10) / 10,
    nitroSeconds: Math.round(spec.nitroDuration * 10) / 10,
    massKg: Math.round(spec.mass),
  };
}
