import { CAREER_EVENTS } from '../config/career';
import { COSMETICS, type CosmeticSlot } from '../config/cosmetics';
import { DIFFICULTY_IDS, type DifficultyId } from '../config/difficulty';
import { TRACKS, type TrackId } from '../config/tracks';
import { MAX_UPGRADE_LEVEL, UPGRADE_IDS, emptyUpgrades, type UpgradeLevels } from '../config/upgrades';
import { VEHICLE_IDS, getVehicle, type VehicleId } from '../config/vehicles';
import { clamp, finiteOr } from '../core/math';

export const SAVE_VERSION = 1;
export const MAX_COINS = 9_999_999;
export const CLAIM_HISTORY = 24;

export type Quality = 'auto' | 'low' | 'medium' | 'high';
export type CameraMode = 'chase' | 'close';
export type ButtonSize = 'small' | 'medium' | 'large';

export interface Settings {
  quality: Quality;
  musicVolume: number;
  sfxVolume: number;
  cameraMode: CameraMode;
  cameraShake: boolean;
  speedEffects: boolean;
  vibration: boolean;
  /** Steering on the right and pedals on the left when true. */
  mirrorControls: boolean;
  buttonSize: ButtonSize;
  autoAccelerate: boolean;
  steeringAssist: boolean;
  stabilityAssist: boolean;
}

export interface CarSave {
  upgrades: UpgradeLevels;
  paint: string;
  wheel: string;
  spoiler: string;
  decal: string;
}

export interface EventProgress {
  stars: number;
  bestTime: number | null;
}

export interface QuickRaceChoice {
  trackId: TrackId;
  difficulty: DifficultyId;
  laps: number;
}

export interface SaveData {
  version: number;
  coins: number;
  cars: Partial<Record<VehicleId, CarSave>>;
  selectedCar: VehicleId;
  /** Purchased cosmetics as "slot:id". */
  cosmetics: string[];
  career: Record<string, EventProgress>;
  bestLaps: Partial<Record<TrackId, number>>;
  /** Time-trial records keyed "track:laps". */
  bestTimes: Record<string, number>;
  settings: Settings;
  tutorialDone: boolean;
  /** Race ids whose rewards were already paid. */
  claimed: string[];
  stats: { races: number; wins: number; podiums: number };
  quickRace: QuickRaceChoice;
}

export function defaultSettings(): Settings {
  return {
    quality: 'auto', musicVolume: 0.55, sfxVolume: 0.8, cameraMode: 'chase', cameraShake: true,
    speedEffects: true, vibration: true, mirrorControls: false, buttonSize: 'medium',
    autoAccelerate: false, steeringAssist: true, stabilityAssist: true,
  };
}

export function newCarSave(id: VehicleId): CarSave {
  const car = getVehicle(id);
  return { upgrades: emptyUpgrades(), paint: car.defaultPaint, wheel: 'stock', spoiler: 'stock', decal: car.defaultDecal };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    coins: 0,
    cars: { ember: newCarSave('ember') },
    selectedCar: 'ember',
    cosmetics: [],
    career: {},
    bestLaps: {},
    bestTimes: {},
    settings: defaultSettings(),
    tutorialDone: false,
    claimed: [],
    stats: { races: 0, wins: 0, podiums: 0 },
    quickRace: { trackId: 'harbor', difficulty: 'normal', laps: 3 },
  };
}

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Loose => (isObject(v) ? v : {});
const count = (v: unknown, max: number): number => Math.floor(clamp(finiteOr(v, 0), 0, max));
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback;
const positiveTime = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 1 && v < 3600 ? v : null;

function cosmeticId(slot: CosmeticSlot, v: unknown, fallback: string): string {
  return oneOf(v, COSMETICS[slot].map((c) => c.id), fallback);
}

/**
 * Rebuilds a save from untrusted data: unknown fields are dropped, missing ones
 * get defaults and out-of-range values are corrected.
 */
export function sanitizeSave(input: unknown): SaveData {
  const raw = obj(input);
  const base = defaultSave();

  const cars: SaveData['cars'] = {};
  const rawCars = obj(raw.cars);
  for (const id of VEHICLE_IDS) {
    if (id !== 'ember' && !isObject(rawCars[id])) continue;
    const source = obj(rawCars[id]);
    const fallback = newCarSave(id);
    const upgrades = emptyUpgrades();
    for (const u of UPGRADE_IDS) upgrades[u] = count(obj(source.upgrades)[u], MAX_UPGRADE_LEVEL);
    cars[id] = {
      upgrades,
      paint: cosmeticId('paint', source.paint, fallback.paint),
      wheel: cosmeticId('wheel', source.wheel, fallback.wheel),
      spoiler: cosmeticId('spoiler', source.spoiler, fallback.spoiler),
      decal: cosmeticId('decal', source.decal, fallback.decal),
    };
  }

  const selected = oneOf(raw.selectedCar, VEHICLE_IDS, 'ember');
  const career: SaveData['career'] = {};
  for (const event of CAREER_EVENTS) {
    const p = obj(raw.career)[event.id];
    if (isObject(p)) career[event.id] = { stars: count(p.stars, 3), bestTime: positiveTime(p.bestTime) };
  }

  const bestLaps: SaveData['bestLaps'] = {};
  const bestTimes: SaveData['bestTimes'] = {};
  for (const track of TRACKS) {
    const lap = positiveTime(obj(raw.bestLaps)[track.id]);
    if (lap !== null) bestLaps[track.id] = lap;
    for (let laps = 1; laps <= 9; laps++) {
      const key = `${track.id}:${laps}`;
      const t = positiveTime(obj(raw.bestTimes)[key]);
      if (t !== null) bestTimes[key] = t;
    }
  }

  const s = obj(raw.settings);
  const d = base.settings;
  const settings: Settings = {
    quality: oneOf(s.quality, ['auto', 'low', 'medium', 'high'] as const, d.quality),
    musicVolume: clamp(finiteOr(s.musicVolume, d.musicVolume), 0, 1),
    sfxVolume: clamp(finiteOr(s.sfxVolume, d.sfxVolume), 0, 1),
    cameraMode: oneOf(s.cameraMode, ['chase', 'close'] as const, d.cameraMode),
    cameraShake: bool(s.cameraShake, d.cameraShake),
    speedEffects: bool(s.speedEffects, d.speedEffects),
    vibration: bool(s.vibration, d.vibration),
    mirrorControls: bool(s.mirrorControls, d.mirrorControls),
    buttonSize: oneOf(s.buttonSize, ['small', 'medium', 'large'] as const, d.buttonSize),
    autoAccelerate: bool(s.autoAccelerate, d.autoAccelerate),
    steeringAssist: bool(s.steeringAssist, d.steeringAssist),
    stabilityAssist: bool(s.stabilityAssist, d.stabilityAssist),
  };

  const validCosmetics = new Set(
    (Object.keys(COSMETICS) as CosmeticSlot[]).flatMap((slot) => COSMETICS[slot].map((c) => `${slot}:${c.id}`)),
  );
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const stats = obj(raw.stats);
  const quick = obj(raw.quickRace);

  return {
    version: SAVE_VERSION,
    coins: count(raw.coins, MAX_COINS),
    cars,
    selectedCar: cars[selected] ? selected : 'ember',
    cosmetics: [...new Set(strings(raw.cosmetics).filter((c) => validCosmetics.has(c)))],
    career,
    bestLaps,
    bestTimes,
    settings,
    tutorialDone: bool(raw.tutorialDone, false),
    claimed: strings(raw.claimed).slice(-CLAIM_HISTORY),
    stats: { races: count(stats.races, 1e9), wins: count(stats.wins, 1e9), podiums: count(stats.podiums, 1e9) },
    quickRace: {
      trackId: oneOf(quick.trackId, TRACKS.map((t) => t.id), 'harbor'),
      difficulty: oneOf(quick.difficulty, DIFFICULTY_IDS, 'normal'),
      laps: Math.max(1, count(quick.laps ?? 3, 9)),
    },
  };
}
