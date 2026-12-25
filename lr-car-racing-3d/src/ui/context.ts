/** What screens may ask the app to do. Screens never own game state. */
import type { RealCarId } from '../config/realCars';
import type { RaceConfig } from '../race/setup';
import type { Tier } from '../render/quality';
import type { SaveManager } from '../save/saveManager';
import type { Settings } from '../save/schema';
import type { ScreenManager } from './screenManager';

export interface UiContext {
  screens: ScreenManager;
  save: SaveManager;
  deviceTier: Tier;
  version: string;
  startRace(config: RaceConfig): void;
  openPlay(): void;
  openCareer(): void;
  openGarage(): void;
  /** Opens the 15-car model showroom. Presentation only; touches no game state. */
  openShowroom(startId?: RealCarId): void;
  openSettings(inRace: boolean): void;
  openHowTo(): void;
  openCredits(): void;
  startTutorial(): void;
  /** Persists a settings change and applies it immediately. */
  changeSettings(change: (settings: Settings) => void): void;
  resetProgress(): Promise<void>;
  exitApp: (() => void) | null;
}
