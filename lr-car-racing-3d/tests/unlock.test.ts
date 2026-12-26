import { describe, expect, it } from 'vitest';
import { UNLOCK_ALL } from '../src/config/access';
import { COSMETICS } from '../src/config/cosmetics';
import { CAREER_EVENTS, CHAPTERS } from '../src/config/career';
import { VEHICLE_IDS } from '../src/config/vehicles';
import { buyUpgrade, chapterUnlocked, eventUnlocked, fitCosmetic, ownsCosmetic } from '../src/economy/economy';
import { SaveManager } from '../src/save/saveManager';
import { defaultSave } from '../src/save/schema';
import { UNLOCK_COIN_FLOOR, unlockEverything } from '../src/save/unlock';
import { MemoryStore } from '../src/save/storage';

describe('test-phase unlock', () => {
  it('is switched on for this build', () => {
    expect(UNLOCK_ALL).toBe(true);
  });

  it('opens every car, upgrade, cosmetic, chapter and event on a brand new profile', async () => {
    const manager = await SaveManager.load(new MemoryStore());
    const data = manager.data;
    for (const id of VEHICLE_IDS) expect(data.cars[id], `car ${id} owned`).toBeDefined();
    expect(data.coins).toBeGreaterThanOrEqual(UNLOCK_COIN_FLOOR);
    for (const slot of Object.keys(COSMETICS) as (keyof typeof COSMETICS)[]) {
      for (const item of COSMETICS[slot]) expect(ownsCosmetic(data, data.selectedCar, slot, item.id)).toBe(true);
    }
    for (const chapter of CHAPTERS) expect(chapterUnlocked(data, chapter)).toBe(true);
    for (const event of CAREER_EVENTS) expect(eventUnlocked(data, event.id)).toBe(true);
  });

  it('lets every upgrade be bought, and a paid cosmetic is free because it is already owned', () => {
    const data = unlockEverything(defaultSave());
    const upgrade = buyUpgrade(data, 'apex', 'engine');
    expect(upgrade.ok).toBe(true);
    const fit = fitCosmetic(data, 'seraph', 'paint', 'pearl');
    expect(fit.ok).toBe(true);
    if (fit.ok) expect(fit.cost).toBe(0);
  });

  it('never reduces coins that were already earned', () => {
    const data = defaultSave();
    data.coins = 5_000_000;
    expect(unlockEverything(data).coins).toBe(5_000_000);
  });

  it('does not change the input save', () => {
    const before = defaultSave();
    const copy = JSON.stringify(before);
    unlockEverything(before);
    expect(JSON.stringify(before)).toBe(copy);
  });
});
