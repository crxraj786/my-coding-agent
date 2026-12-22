import type { VehicleConfig } from './vehicles';

export type UpgradeId = 'engine' | 'tyres' | 'brakes' | 'nitro' | 'weight';

export interface UpgradeDefinition {
  id: UpgradeId;
  name: string;
  description: string;
}

export const UPGRADES: readonly UpgradeDefinition[] = [
  { id: 'engine', name: 'Engine', description: 'Stronger acceleration and a little more top speed.' },
  { id: 'tyres', name: 'Tyres', description: 'More cornering grip and traction.' },
  { id: 'brakes', name: 'Brakes', description: 'Shorter braking distances.' },
  { id: 'nitro', name: 'Nitro', description: 'Longer and stronger boost.' },
  { id: 'weight', name: 'Weight Reduction', description: 'A lighter car that accelerates and turns better.' },
];

export const UPGRADE_IDS: readonly UpgradeId[] = UPGRADES.map((u) => u.id);
export const MAX_UPGRADE_LEVEL = 5;

/** Cumulative stat bonus per level — diminishing returns at high levels. */
export const UPGRADE_BONUS = [0, 0.04, 0.072, 0.098, 0.118, 0.132] as const;

const BASE_COST = [600, 1000, 1600, 2400, 3400] as const;

export type UpgradeLevels = Record<UpgradeId, number>;

export const emptyUpgrades = (): UpgradeLevels => ({ engine: 0, tyres: 0, brakes: 0, nitro: 0, weight: 0 });

/** Cost to go from `level` to `level + 1`, or null when already at max. */
export function upgradeCost(car: VehicleConfig, level: number): number | null {
  if (level < 0 || level >= MAX_UPGRADE_LEVEL) return null;
  return Math.round((BASE_COST[level]! * car.upgradeCostFactor) / 50) * 50;
}
