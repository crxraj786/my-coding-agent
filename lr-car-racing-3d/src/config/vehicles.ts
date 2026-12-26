/**
 * Vehicle roster. All names and designs are original and fictional.
 * Physical units: metres, seconds, kilograms. Speeds are m/s (x3.6 = km/h).
 */
export type VehicleId = 'ember' | 'shrike' | 'ironclad' | 'sidewinder' | 'seraph' | 'apex';

export type BodyStyle = 'sport' | 'hatch' | 'muscle' | 'drift' | 'super' | 'prototype';

export interface VehicleConfig {
  id: VehicleId;
  name: string;
  vehicleClass: string;
  description: string;
  mass: number;
  topSpeed: number;
  /** Peak engine acceleration at low speed (m/s^2). */
  acceleration: number;
  brakeDecel: number;
  /** Lateral tyre friction coefficient. */
  grip: number;
  /** Extra grip fraction at top speed from aerodynamics. */
  downforce: number;
  /** How quickly yaw follows steering (1/s). */
  steerResponse: number;
  maxSteer: number;
  /** Speed (m/s) at which the steering lock is halved. */
  steerSpeedRef: number;
  /** Longitudinal friction coefficient (limits launch acceleration). */
  tractionMu: number;
  /** Lateral grip multiplier while drifting (lower = looser). */
  driftGrip: number;
  driftYaw: number;
  /** Throttle-induced oversteer (0 = none). */
  powerOversteer: number;
  nitroAccel: number;
  nitroTopBonus: number;
  /** Seconds of boost from a full gauge. */
  nitroDuration: number;
  /** Gauge fraction recharged per second (drifting charges faster). */
  nitroRegen: number;
  price: number;
  unlockStars: number;
  upgradeCostFactor: number;
  engine: { cylinders: number; pitch: number };
  body: BodyStyle;
  defaultPaint: string;
  defaultDecal: string;
}

export const VEHICLES: readonly VehicleConfig[] = [
  {
    id: 'ember', name: 'LR Ember', vehicleClass: 'Starter Sport',
    description: 'Balanced and forgiving. Predictable steering and friendly grip.',
    mass: 1250, topSpeed: 63, acceleration: 8.4, brakeDecel: 14, grip: 1.4, downforce: 0.12,
    steerResponse: 10.1, maxSteer: 0.55, steerSpeedRef: 26, tractionMu: 1.1, driftGrip: 0.55, driftYaw: 0.55,
    powerOversteer: 0, nitroAccel: 5.5, nitroTopBonus: 0.14, nitroDuration: 3.2, nitroRegen: 0.045,
    price: 0, unlockStars: 0, upgradeCostFactor: 1, engine: { cylinders: 4, pitch: 1 }, body: 'sport',
    defaultPaint: 'crimson', defaultDecal: 'twin',
  },
  {
    id: 'shrike', name: 'Shrike RS', vehicleClass: 'Street Tuner',
    description: 'Agile hot hatch. Snappy turn-in makes tight corners easy.',
    mass: 1150, topSpeed: 66, acceleration: 9.0, brakeDecel: 14.5, grip: 1.48, downforce: 0.14,
    steerResponse: 13.5, maxSteer: 0.6, steerSpeedRef: 28, tractionMu: 1.15, driftGrip: 0.55, driftYaw: 0.6,
    powerOversteer: 0, nitroAccel: 5.5, nitroTopBonus: 0.14, nitroDuration: 3.2, nitroRegen: 0.05,
    price: 4000, unlockStars: 2, upgradeCostFactor: 1.1, engine: { cylinders: 4, pitch: 1.18 }, body: 'hatch',
    defaultPaint: 'electric', defaultDecal: 'side',
  },
  {
    id: 'ironclad', name: 'Ironclad V8', vehicleClass: 'Muscle',
    description: 'Huge straight-line power. Heavy through corners, so brake early.',
    mass: 1650, topSpeed: 73, acceleration: 10.6, brakeDecel: 13, grip: 1.33, downforce: 0.1,
    steerResponse: 7.8, maxSteer: 0.52, steerSpeedRef: 25, tractionMu: 1.2, driftGrip: 0.5, driftYaw: 0.5,
    powerOversteer: 0.25, nitroAccel: 6.5, nitroTopBonus: 0.12, nitroDuration: 2.8, nitroRegen: 0.042,
    price: 8000, unlockStars: 6, upgradeCostFactor: 1.25, engine: { cylinders: 8, pitch: 0.72 }, body: 'muscle',
    defaultPaint: 'graphite', defaultDecal: 'twin',
  },
  {
    id: 'sidewinder', name: 'Sidewinder SX', vehicleClass: 'Drift Spec',
    description: 'Rear-drive slider. Initiate drifts easily and recharge nitro fast.',
    mass: 1300, topSpeed: 69, acceleration: 9.6, brakeDecel: 14, grip: 1.38, downforce: 0.12,
    steerResponse: 11.5, maxSteer: 0.62, steerSpeedRef: 28, tractionMu: 1.05, driftGrip: 0.42, driftYaw: 0.85,
    powerOversteer: 0.55, nitroAccel: 6, nitroTopBonus: 0.14, nitroDuration: 3.4, nitroRegen: 0.06,
    price: 11000, unlockStars: 10, upgradeCostFactor: 1.2, engine: { cylinders: 6, pitch: 0.95 }, body: 'drift',
    defaultPaint: 'sunburst', defaultDecal: 'side',
  },
  {
    id: 'seraph', name: 'Seraph GT', vehicleClass: 'Supercar',
    description: 'Blistering speed with precise, demanding handling.',
    mass: 1380, topSpeed: 84, acceleration: 11.6, brakeDecel: 16, grip: 1.55, downforce: 0.2,
    steerResponse: 11.1, maxSteer: 0.54, steerSpeedRef: 30, tractionMu: 1.3, driftGrip: 0.5, driftYaw: 0.55,
    powerOversteer: 0.15, nitroAccel: 6.5, nitroTopBonus: 0.12, nitroDuration: 3, nitroRegen: 0.045,
    price: 18000, unlockStars: 16, upgradeCostFactor: 1.5, engine: { cylinders: 10, pitch: 1.3 }, body: 'super',
    defaultPaint: 'crimson', defaultDecal: 'twin',
  },
  {
    id: 'apex', name: 'Apex LMX', vehicleClass: 'Track Prototype',
    description: 'Circuit specialist. Huge downforce, fierce brakes, rock steady.',
    mass: 960, topSpeed: 81, acceleration: 11.4, brakeDecel: 18.5, grip: 1.68, downforce: 0.3,
    steerResponse: 14.2, maxSteer: 0.52, steerSpeedRef: 32, tractionMu: 1.4, driftGrip: 0.55, driftYaw: 0.45,
    powerOversteer: 0, nitroAccel: 6, nitroTopBonus: 0.1, nitroDuration: 2.8, nitroRegen: 0.045,
    price: 25000, unlockStars: 22, upgradeCostFactor: 1.6, engine: { cylinders: 8, pitch: 1.45 }, body: 'prototype',
    defaultPaint: 'silver', defaultDecal: 'twin',
  },
];

export const VEHICLE_IDS: readonly VehicleId[] = VEHICLES.map((v) => v.id);

export function getVehicle(id: string): VehicleConfig {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES[0]!;
}
