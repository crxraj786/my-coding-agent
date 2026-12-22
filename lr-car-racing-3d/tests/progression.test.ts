import { describe, expect, it } from 'vitest';
import { CAREER_EVENTS, CHAPTERS } from '../src/config/career';
import { MAX_UPGRADE_LEVEL } from '../src/config/upgrades';
import { getVehicle } from '../src/config/vehicles';
import {
  buyCar, buyUpgrade, chapterUnlocked, eventUnlocked, fitCosmetic, selectCar, settleRace, totalStars,
} from '../src/economy/economy';
import type { RaceResult } from '../src/race/simulation';
import { BACKUP_KEY, DAMAGED_KEY, SAVE_KEY, SaveManager, decodeSave, encodeSave } from '../src/save/saveManager';
import { defaultSave, sanitizeSave, type SaveData } from '../src/save/schema';
import { MemoryStore } from '../src/save/storage';

const rich = (coins = 100_000, stars = 0): SaveData => {
  const data = defaultSave();
  data.coins = coins;
  for (const event of CAREER_EVENTS) {
    if (stars <= 0) break;
    data.career[event.id] = { stars: Math.min(3, stars), bestTime: null };
    stars -= 3;
  }
  return data;
};

function result(raceId: string, position = 1, time: number | null = 90, mode: RaceResult['mode'] = 'circuit'): RaceResult {
  const player = { index: 0, name: 'You', isPlayer: true, position, time, estimated: false, bestLap: 40, laps: 2 };
  return {
    raceId, trackId: 'harbor', mode, laps: 2, difficulty: 'normal', player,
    entries: [player, { ...player, index: 1, isPlayer: false, position: position === 1 ? 2 : 1 }],
    lapTimes: [45, 45], driftScore: 400, wallHits: 0, topSpeedKmh: 210,
  };
}

describe('economy', () => {
  it('starts with only the starter car and no coins', () => {
    const data = defaultSave();
    expect(Object.keys(data.cars)).toEqual(['ember']);
    expect(data.coins).toBe(0);
    expect(buyCar(data, 'shrike')).toEqual({ ok: false, reason: 'locked' });
    expect(selectCar(data, 'shrike')).toBeNull();
  });

  it('buys a car only when unlocked and affordable, without going negative', () => {
    const car = getVehicle('shrike');
    expect(buyCar(rich(car.price - 1, 6), 'shrike')).toEqual({ ok: false, reason: 'coins' });
    const before = rich(car.price, 6);
    const bought = buyCar(before, 'shrike');
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(bought.data.coins).toBe(0);
    expect(bought.data.selectedCar).toBe('shrike');
    expect(before.coins).toBe(car.price);
    expect(before.cars.shrike).toBeUndefined();
    expect(buyCar(bought.data, 'shrike')).toEqual({ ok: false, reason: 'owned' });
  });

  it('caps upgrades and charges the listed price each time', () => {
    let data = rich();
    let spent = 0;
    for (let level = 0; level < MAX_UPGRADE_LEVEL; level++) {
      const next = buyUpgrade(data, 'ember', 'engine');
      expect(next.ok).toBe(true);
      if (!next.ok) return;
      spent += next.cost;
      data = next.data;
    }
    expect(data.cars.ember!.upgrades.engine).toBe(MAX_UPGRADE_LEVEL);
    expect(data.coins).toBe(100_000 - spent);
    expect(buyUpgrade(data, 'ember', 'engine')).toEqual({ ok: false, reason: 'max' });
    expect(buyUpgrade(data, 'apex', 'engine')).toEqual({ ok: false, reason: 'locked' });
  });

  it('charges for a cosmetic once and then fits it for free', () => {
    const first = fitCosmetic(rich(), 'ember', 'paint', 'violet');
    expect(first.ok && first.cost).toBe(800);
    if (!first.ok) return;
    const back = fitCosmetic(first.data, 'ember', 'paint', 'crimson');
    expect(back.ok && back.cost).toBe(0);
    if (!back.ok) return;
    const again = fitCosmetic(back.data, 'ember', 'paint', 'violet');
    expect(again.ok && again.cost).toBe(0);
    expect(fitCosmetic(rich(10), 'ember', 'wheel', 'aero')).toEqual({ ok: false, reason: 'coins' });
    expect(fitCosmetic(rich(), 'ember', 'wheel', 'gold')).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('pays a race reward exactly once', () => {
    const first = settleRace(defaultSave(), result('race-1'), 'r1');
    expect(first.reward.total).toBeGreaterThan(0);
    expect(first.data.coins).toBe(first.reward.total);
    expect(first.data.career.r1!.stars).toBe(3);
    const second = settleRace(first.data, result('race-1'), 'r1');
    expect(second.alreadyClaimed).toBe(true);
    expect(second.reward.total).toBe(0);
    expect(second.data.coins).toBe(first.data.coins);
  });

  it('never lowers stars and pays nothing for an abandoned race', () => {
    const won = settleRace(defaultSave(), result('a'), 'r1').data;
    const worse = settleRace(won, result('b', 3, 120), 'r1').data;
    expect(worse.career.r1).toEqual({ stars: 3, bestTime: 90 });
    const abandoned = settleRace(worse, result('c', 2, null), 'r1');
    expect(abandoned.reward.total).toBe(0);
    expect(abandoned.data.coins).toBe(worse.coins);
    expect(abandoned.data.stats.races).toBe(worse.stats.races);
  });

  it('unlocks events in order and chapters by stars', () => {
    const data = defaultSave();
    expect(eventUnlocked(data, 'r1')).toBe(true);
    expect(eventUnlocked(data, 'r2')).toBe(false);
    expect(eventUnlocked(data, 'c1')).toBe(false);
    const after = settleRace(data, result('x', 2), 'r1').data;
    expect(totalStars(after)).toBe(2);
    expect(eventUnlocked(after, 'r2')).toBe(true);
    expect(chapterUnlocked(after, CHAPTERS[1]!)).toBe(false);
    expect(chapterUnlocked(rich(0, 4), CHAPTERS[1]!)).toBe(true);
    expect(eventUnlocked(rich(0, 4), 'c1')).toBe(true);
  });
});

describe('save system', () => {
  it('round-trips through storage', async () => {
    const store = new MemoryStore();
    const manager = await SaveManager.load(store);
    expect(manager.notice).toBeNull();
    await manager.update((d) => {
      d.coins = 1234;
      d.settings.mirrorControls = true;
      d.tutorialDone = true;
    });
    const again = await SaveManager.load(store);
    expect(again.data.coins).toBe(1234);
    expect(again.data.settings.mirrorControls).toBe(true);
    expect(again.data.tutorialDone).toBe(true);
  });

  it('restores the backup when the save is damaged and keeps the damaged copy', async () => {
    const store = new MemoryStore();
    const manager = await SaveManager.load(store);
    await manager.update((d) => void (d.coins = 500));
    await manager.update((d) => void (d.coins = 900));
    store.values.set(SAVE_KEY, store.values.get(SAVE_KEY)!.replace('900', '999999'));
    const restored = await SaveManager.load(store);
    expect(restored.data.coins).toBe(500);
    expect(restored.notice).toMatch(/backup/);
    expect(store.values.get(DAMAGED_KEY)).toContain('999999');
    // The next write must not push the damaged data over the good backup.
    await restored.update((d) => void (d.coins = 600));
    expect(decodeSave(store.values.get(BACKUP_KEY)!)!.coins).toBe(500);
    expect((await SaveManager.load(store)).data.coins).toBe(600);
  });

  it('starts a fresh profile with a notice when nothing is readable', async () => {
    const store = new MemoryStore();
    store.values.set(SAVE_KEY, '{not json');
    const manager = await SaveManager.load(store);
    expect(manager.data).toEqual(defaultSave());
    expect(manager.notice).toBeTruthy();
    expect(store.values.get(DAMAGED_KEY)).toBe('{not json');
    expect(store.values.get(SAVE_KEY)).toBe('{not json');
  });

  it('keeps running when storage fails', async () => {
    const manager = await SaveManager.load({
      get: async () => null,
      set: async () => {
        throw new Error('quota');
      },
    });
    await manager.update((d) => void (d.coins = 5));
    expect(manager.writeFailed).toBe(true);
    expect(manager.data.coins).toBe(5);
  });

  it('repairs out-of-range and unknown values', () => {
    const data = sanitizeSave({
      version: 1, coins: -50, selectedCar: 'apex', cosmetics: ['paint:violet', 'paint:violet', 'cheat:all'],
      cars: { ember: { upgrades: { engine: 99, tyres: -3, nitro: 'x' }, paint: 'invisible' }, hacked: {} },
      career: { r1: { stars: 12, bestTime: -4 }, nope: { stars: 3 } },
      settings: { musicVolume: 9, quality: 'ultra' }, quickRace: { laps: 1000 },
    });
    expect(data.coins).toBe(0);
    expect(data.selectedCar).toBe('ember');
    expect(data.cosmetics).toEqual(['paint:violet']);
    expect(data.cars.ember!.upgrades).toEqual({ engine: 5, tyres: 0, brakes: 0, nitro: 0, weight: 0 });
    expect(data.cars.ember!.paint).toBe('crimson');
    expect(Object.keys(data.cars)).toEqual(['ember']);
    expect(data.career).toEqual({ r1: { stars: 3, bestTime: null } });
    expect(data.settings.musicVolume).toBe(1);
    expect(data.settings.quality).toBe('auto');
    expect(data.quickRace.laps).toBe(9);
    expect(sanitizeSave(null)).toEqual(defaultSave());
    expect(decodeSave(encodeSave(data))).toEqual(data);
  });
});
