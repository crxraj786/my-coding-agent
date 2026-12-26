import { describe, expect, it, vi } from 'vitest';
import { CAREER_EVENTS, CHAPTERS } from '../src/config/career';
import { buyCar, chapterUnlocked, eventUnlocked, settleRace, totalStars } from '../src/economy/economy';
import type { RaceResult } from '../src/race/simulation';
import { BACKUP_KEY, DAMAGED_KEY, SAVE_KEY, SaveManager, decodeSave } from '../src/save/saveManager';
import { defaultSave, type SaveData } from '../src/save/schema';
import { MemoryStore } from '../src/save/storage';

// These tests cover the lock, star and save-recovery rules exactly as they are built. The whole file runs with
// the test-phase unlock switched off; tests/unlock.test.ts covers the switched-on behaviour.
vi.mock('../src/config/access', () => ({ UNLOCK_ALL: false }));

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

describe('locked game rules', () => {
  it('a new profile can only buy the starter car, and only once it has the stars', () => {
    const data = defaultSave();
    data.coins = 100_000;
    expect(buyCar(data, 'shrike')).toEqual({ ok: false, reason: 'locked' });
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
});
