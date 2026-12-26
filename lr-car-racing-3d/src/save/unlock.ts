import { COSMETICS, type CosmeticSlot } from '../config/cosmetics';
import { VEHICLE_IDS } from '../config/vehicles';
import { newCarSave, type SaveData } from './schema';

/** Coins a test profile is topped up to. Below the save cap, so rewards keep adding up visibly. */
export const UNLOCK_COIN_FLOOR = 1_000_000;

/**
 * Opens everything in a save: every car owned, every paid cosmetic owned, and a coin floor so upgrades
 * can be bought and race rewards still show up as they are earned. Nothing already earned is reduced.
 * Pure: it returns a new object and leaves the input untouched. Used only while UNLOCK_ALL is on.
 */
export function unlockEverything(data: SaveData): SaveData {
  const cars = { ...data.cars };
  for (const id of VEHICLE_IDS) cars[id] = cars[id] ?? newCarSave(id);
  const cosmetics = new Set(data.cosmetics);
  for (const slot of Object.keys(COSMETICS) as CosmeticSlot[]) {
    for (const item of COSMETICS[slot]) {
      if (item.price > 0) cosmetics.add(`${slot}:${item.id}`);
    }
  }
  return { ...data, coins: Math.max(data.coins, UNLOCK_COIN_FLOOR), cars, cosmetics: [...cosmetics] };
}
