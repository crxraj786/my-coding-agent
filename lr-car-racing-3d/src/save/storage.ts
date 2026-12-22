import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export class MemoryStore implements KeyValueStore {
  readonly values = new Map<string, string>();
  async get(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }
  async set(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }
}

class LocalStore implements KeyValueStore {
  async get(key: string): Promise<string | null> {
    return window.localStorage.getItem(key);
  }
  async set(key: string, value: string): Promise<void> {
    window.localStorage.setItem(key, value);
  }
}

/** Android keeps preferences even when the WebView cache is cleared. */
class NativeStore implements KeyValueStore {
  async get(key: string): Promise<string | null> {
    return (await Preferences.get({ key })).value;
  }
  async set(key: string, value: string): Promise<void> {
    await Preferences.set({ key, value });
  }
}

export function createStore(): KeyValueStore {
  if (Capacitor.isNativePlatform()) return new NativeStore();
  try {
    window.localStorage.getItem('lr.probe');
    return new LocalStore();
  } catch {
    // Storage blocked (private mode or sandboxed frame): progress lasts for this session.
    return new MemoryStore();
  }
}
