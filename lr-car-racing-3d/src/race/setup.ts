/** Turns a menu choice plus the save file into the racers for one race. Pure. */
import type { CareerEvent } from '../config/career';
import { PAINTS } from '../config/cosmetics';
import type { DifficultyId } from '../config/difficulty';
import type { TrackId } from '../config/tracks';
import { UPGRADE_IDS, emptyUpgrades, type UpgradeLevels } from '../config/upgrades';
import { VEHICLE_IDS, type VehicleId } from '../config/vehicles';
import { newCarSave, type SaveData } from '../save/schema';
import { buildSpec } from '../vehicle/spec';
import type { RaceMode } from './director';
import type { RacerSetup } from './simulation';

export interface RaceConfig {
  kind: 'quick' | 'career' | 'tutorial';
  mode: RaceMode;
  trackId: TrackId;
  laps: number;
  difficulty: DifficultyId;
  opponents: number;
  eventId?: string;
  /** Car class for rivals; quick races follow the player's car when unset. */
  rivalCar?: VehicleId;
}

export const QUICK_OPPONENTS = 5;

export const RIVAL_NAMES = ['R. Vega', 'K. Moreno', 'A. Sato', 'J. Okafor', 'M. Lindqvist', 'P. Rao', 'D. Castell'];
const RIVAL_DECALS = ['twin', 'side', 'number', 'chevron', 'none'];

export function careerConfig(event: CareerEvent): RaceConfig {
  return {
    kind: 'career', mode: event.mode, trackId: event.trackId, laps: event.laps,
    difficulty: event.difficulty, opponents: event.opponents, eventId: event.id, rivalCar: event.rivalCar,
  };
}

export function tutorialConfig(): RaceConfig {
  return { kind: 'tutorial', mode: 'free', trackId: 'harbor', laps: 1, difficulty: 'easy', opponents: 0 };
}

/** Upgrade levels for quick-race rivals: they keep pace with the player's garage. */
function rivalUpgrades(player: UpgradeLevels, difficulty: DifficultyId): UpgradeLevels {
  const average = UPGRADE_IDS.reduce((sum, id) => sum + player[id], 0) / UPGRADE_IDS.length;
  const level = difficulty === 'hard' ? Math.round(average) : difficulty === 'normal' ? Math.floor(average / 2) : 0;
  const levels = emptyUpgrades();
  for (const id of UPGRADE_IDS) levels[id] = level;
  return levels;
}

/** Most rivals drive the reference car; a few drive the class below for spread. */
function rivalCar(reference: VehicleId, index: number): VehicleId {
  const i = VEHICLE_IDS.indexOf(reference);
  if (index % 3 === 2 && i > 0) return VEHICLE_IDS[i - 1]!;
  return reference;
}

export function buildRacers(data: Readonly<SaveData>, config: RaceConfig): RacerSetup[] {
  const carId = data.selectedCar;
  const owned = data.cars[carId] ?? newCarSave(carId);
  const player: RacerSetup = {
    name: 'You', isPlayer: true, carId, spec: buildSpec(carId, owned.upgrades),
    paint: owned.paint, decal: owned.decal, wheel: owned.wheel, spoiler: owned.spoiler,
    assists: { steering: data.settings.steeringAssist, stability: data.settings.stabilityAssist },
  };
  if (config.mode !== 'circuit') return [player];

  const reference = config.rivalCar ?? carId;
  const paints = PAINTS.map((p) => p.id).filter((id) => id !== owned.paint);
  const rivals = Array.from({ length: config.opponents }, (_, i): RacerSetup => {
    const id = rivalCar(reference, i);
    // Career rivals are stock so every event has a fixed, learnable pace.
    const levels = config.kind === 'career' ? emptyUpgrades() : rivalUpgrades(owned.upgrades, config.difficulty);
    return {
      name: RIVAL_NAMES[i % RIVAL_NAMES.length]!, isPlayer: false, carId: id, spec: buildSpec(id, levels),
      paint: paints[(i * 3 + 1) % paints.length]!, decal: RIVAL_DECALS[i % RIVAL_DECALS.length]!,
      wheel: 'stock', spoiler: 'stock',
    };
  });
  return [player, ...rivals];
}
