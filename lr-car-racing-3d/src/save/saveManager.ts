import { UNLOCK_ALL } from '../config/access';
import { SAVE_VERSION, defaultSave, sanitizeSave, type SaveData } from './schema';
import { unlockEverything } from './unlock';
import type { KeyValueStore } from './storage';

export const SAVE_KEY = 'lr.save';
export const BACKUP_KEY = 'lr.save.bak';
export const DAMAGED_KEY = 'lr.save.damaged';

export function checksum(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function encodeSave(data: SaveData): string {
  const payload = JSON.stringify(data);
  return JSON.stringify({ format: 'lr-save', checksum: checksum(payload), payload });
}

export function decodeSave(text: string | null): SaveData | null {
  if (!text) return null;
  try {
    const envelope = JSON.parse(text) as { format?: unknown; checksum?: unknown; payload?: unknown };
    if (envelope.format !== 'lr-save' || typeof envelope.payload !== 'string') return null;
    if (envelope.checksum !== checksum(envelope.payload)) return null;
    const raw = JSON.parse(envelope.payload) as { version?: unknown };
    if (typeof raw?.version !== 'number' || raw.version < 1) return null;
    return sanitizeSave(migrate(raw as Record<string, unknown>));
  } catch {
    return null;
  }
}

/** Upgrade steps keyed by the version they start from. Add one per schema change. */
export const MIGRATIONS: Record<number, (data: Record<string, unknown>) => Record<string, unknown>> = {};

export function migrate(data: Record<string, unknown>): Record<string, unknown> {
  let current = data;
  for (let v = Number(current.version); v < SAVE_VERSION; v++) {
    current = { ...(MIGRATIONS[v]?.(current) ?? current), version: v + 1 };
  }
  return current;
}

export class SaveManager {
  private queue: Promise<void> = Promise.resolve();
  /** Set when the player should be told something happened to their save. */
  notice: string | null = null;
  /** True after a write failed; progress is then only held in memory. */
  writeFailed = false;

  private constructor(private readonly store: KeyValueStore, private current: SaveData) {
    if (UNLOCK_ALL) this.current = unlockEverything(current);
  }

  get data(): Readonly<SaveData> {
    return this.current;
  }

  static async load(store: KeyValueStore): Promise<SaveManager> {
    const read = async (key: string): Promise<string | null> => {
      try {
        return await store.get(key);
      } catch {
        return null;
      }
    };
    const primaryText = await read(SAVE_KEY);
    const primary = decodeSave(primaryText);
    if (primary) return new SaveManager(store, primary);

    const backup = decodeSave(await read(BACKUP_KEY));
    // Keep the unreadable data so it is never silently destroyed.
    if (primaryText) {
      try {
        await store.set(DAMAGED_KEY, primaryText);
      } catch {
        /* storage full: nothing else we can do */
      }
    }
    const manager = new SaveManager(store, backup ?? defaultSave());
    if (backup) manager.notice = 'Your save file was damaged, so the last backup was restored.';
    else if (primaryText) manager.notice = 'Your save file could not be read. A new profile was started.';
    return manager;
  }

  /** Replaces the whole save in one step, then persists it. */
  commit(next: SaveData): Promise<void> {
    this.current = next;
    const text = encodeSave(next);
    this.queue = this.queue.then(async () => {
      try {
        const previous = await this.store.get(SAVE_KEY);
        if (previous && decodeSave(previous)) await this.store.set(BACKUP_KEY, previous);
        await this.store.set(SAVE_KEY, text);
        this.writeFailed = false;
      } catch {
        this.writeFailed = true;
      }
    });
    return this.queue;
  }

  update(change: (draft: SaveData) => void): Promise<void> {
    const draft = structuredClone(this.current);
    change(draft);
    return this.commit(draft);
  }

  flush(): Promise<void> {
    return this.queue;
  }
}
