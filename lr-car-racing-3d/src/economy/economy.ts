import { UNLOCK_ALL } from '../config/access';
import { CAREER_EVENTS, CHAPTERS, type Chapter } from '../config/career';
import { COSMETICS, type CosmeticSlot } from '../config/cosmetics';
import { upgradeCost, type UpgradeId } from '../config/upgrades';
import { getVehicle, type VehicleId } from '../config/vehicles';
import { computeReward, type Reward, type TimeTargets } from '../race/rewards';
import type { RaceResult } from '../race/simulation';
import { CLAIM_HISTORY, MAX_COINS, newCarSave, type SaveData } from '../save/schema';

export type PurchaseFailure = 'owned' | 'locked' | 'coins' | 'max' | 'unavailable';
export type Purchase = { ok: true; data: SaveData; cost: number } | { ok: false; reason: PurchaseFailure };

const fail = (reason: PurchaseFailure): Purchase => ({ ok: false, reason });

export function totalStars(data: SaveData): number {
  return CAREER_EVENTS.reduce((sum, e) => sum + (data.career[e.id]?.stars ?? 0), 0);
}

export function chapterUnlocked(data: SaveData, chapter: Chapter): boolean {
  if (UNLOCK_ALL) return true;
  return totalStars(data) >= chapter.requiredStars;
}

/** Events open in order inside an unlocked chapter. */
export function eventUnlocked(data: SaveData, eventId: string): boolean {
  for (const chapter of CHAPTERS) {
    const i = chapter.events.findIndex((e) => e.id === eventId);
    if (i < 0) continue;
    if (UNLOCK_ALL) return true;
    if (!chapterUnlocked(data, chapter)) return false;
    return i === 0 || (data.career[chapter.events[i - 1]!.id]?.stars ?? 0) > 0;
  }
  return false;
}

/** Builds a new save with `cost` taken off, so a purchase is all-or-nothing. */
function spend(data: SaveData, cost: number, apply: (draft: SaveData) => void): Purchase {
  if (data.coins < cost) return fail('coins');
  const draft = structuredClone(data);
  draft.coins -= cost;
  apply(draft);
  return { ok: true, data: draft, cost };
}

export function buyCar(data: SaveData, id: VehicleId): Purchase {
  const car = getVehicle(id);
  if (car.id !== id) return fail('unavailable');
  if (data.cars[id]) return fail('owned');
  if (totalStars(data) < car.unlockStars) return fail('locked');
  return spend(data, car.price, (d) => {
    d.cars[id] = newCarSave(id);
    d.selectedCar = id;
  });
}

export function selectCar(data: SaveData, id: VehicleId): SaveData | null {
  if (!data.cars[id]) return null;
  return { ...structuredClone(data), selectedCar: id };
}

export function buyUpgrade(data: SaveData, carId: VehicleId, upgrade: UpgradeId): Purchase {
  const owned = data.cars[carId];
  if (!owned) return fail('locked');
  const cost = upgradeCost(getVehicle(carId), owned.upgrades[upgrade]);
  if (cost === null) return fail('max');
  return spend(data, cost, (d) => {
    d.cars[carId]!.upgrades[upgrade]++;
  });
}

export function ownsCosmetic(data: SaveData, carId: VehicleId, slot: CosmeticSlot, id: string): boolean {
  const item = COSMETICS[slot].find((c) => c.id === id);
  if (!item) return false;
  const car = getVehicle(carId);
  const factory = (slot === 'paint' && car.defaultPaint === id) || (slot === 'decal' && car.defaultDecal === id);
  return item.price === 0 || factory || data.cosmetics.includes(`${slot}:${id}`);
}

/** Buys (if needed) and fits a cosmetic in one atomic step. */
export function fitCosmetic(data: SaveData, carId: VehicleId, slot: CosmeticSlot, id: string): Purchase {
  const item = COSMETICS[slot].find((c) => c.id === id);
  if (!item) return fail('unavailable');
  if (!data.cars[carId]) return fail('locked');
  const owned = ownsCosmetic(data, carId, slot, id);
  return spend(data, owned ? 0 : item.price, (d) => {
    if (!owned) d.cosmetics.push(`${slot}:${id}`);
    d.cars[carId]![slot] = id;
  });
}

export interface Settlement {
  data: SaveData;
  reward: Reward;
  newBestLap: boolean;
  newBestTime: boolean;
  alreadyClaimed: boolean;
}

/**
 * Applies a finished race to the save exactly once. Calling it again with the
 * same race changes nothing and pays nothing.
 */
export function settleRace(data: SaveData, result: RaceResult, eventId?: string, targets?: TimeTargets): Settlement {
  const none: Reward = { lines: [], total: 0, stars: 0 };
  if (data.claimed.includes(result.raceId)) {
    return { data, reward: none, newBestLap: false, newBestTime: false, alreadyClaimed: true };
  }
  const draft = structuredClone(data);
  const finished = result.player.time !== null && result.mode !== 'free';
  const trackId = result.trackId;

  const lap = result.player.bestLap;
  const newBestLap = lap !== null && lap < (draft.bestLaps[trackId] ?? Infinity);
  if (newBestLap) draft.bestLaps[trackId] = lap;

  let newBestTime = false;
  if (finished && result.mode === 'timetrial') {
    const key = `${trackId}:${result.laps}`;
    newBestTime = result.player.time! < (draft.bestTimes[key] ?? Infinity);
    if (newBestTime) draft.bestTimes[key] = result.player.time!;
  }

  let reward = none;
  if (finished) {
    const event = CAREER_EVENTS.find((e) => e.id === eventId);
    const previous = event ? draft.career[event.id] : undefined;
    reward = computeReward(result, {
      purse: event?.purse,
      targets,
      firstCompletion: !!event && (previous?.stars ?? 0) === 0,
      newBestLap,
    });
    if (event) {
      draft.career[event.id] = {
        stars: Math.max(previous?.stars ?? 0, reward.stars),
        bestTime: Math.min(previous?.bestTime ?? Infinity, result.player.time!),
      };
    }
    draft.coins = Math.min(MAX_COINS, draft.coins + reward.total);
    draft.stats.races++;
    if (result.entries.length > 1) {
      if (result.player.position === 1) draft.stats.wins++;
      if (result.player.position <= 3) draft.stats.podiums++;
    }
  }
  draft.claimed = [...draft.claimed, result.raceId].slice(-CLAIM_HISTORY);
  return { data: draft, reward, newBestLap, newBestTime, alreadyClaimed: false };
}
