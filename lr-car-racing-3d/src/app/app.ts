/** Owns the services, the screen flow and the frame loop. */
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { AudioManager } from '../audio/audioManager';
import { getVehicle } from '../config/vehicles';
import { InputController } from '../input/inputController';
import { careerConfig, tutorialConfig, type RaceConfig } from '../race/setup';
import { detectTier, resolveQuality } from '../render/quality';
import { Renderer } from '../render/renderer';
import { Showroom } from '../render/showroom';
import { SaveManager } from '../save/saveManager';
import { createStore } from '../save/storage';
import { defaultSave, newCarSave, type Settings } from '../save/schema';
import type { UiContext } from '../ui/context';
import { uiHooks } from '../ui/dom';
import { garageScreen } from '../ui/garageScreen';
import {
  careerScreen, creditsScreen, howToScreen, mainMenu, nextEvent, playScreen, settingsScreen,
} from '../ui/menuScreens';
import { loadingScreen, pauseScreen, resultsScreen } from '../ui/raceScreens';
import { ScreenManager } from '../ui/screenManager';
import { Diagnostics } from './diagnostics';
import { RaceSession, type RaceOutcome, type SessionCallbacks } from './raceSession';

/** Lets the browser paint before the next heavy loading step. */
const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => window.setTimeout(resolve, 0)));

const element = (id: string) => document.getElementById(id)!;

export class App implements UiContext {
  readonly screens = new ScreenManager(element('ui'), element('modal'), element('toast'));
  readonly deviceTier = detectTier();
  readonly version = __APP_VERSION__;
  readonly exitApp: (() => void) | null;
  private readonly audio = new AudioManager();
  private readonly input = new InputController();
  private readonly diagnostics = new Diagnostics();
  private readonly showroom: Showroom;
  private session: RaceSession | null = null;
  private loading = false;
  private last = performance.now();
  private menuClock = 0;

  private constructor(private readonly renderer: Renderer, readonly save: SaveManager) {
    this.showroom = new Showroom(renderer);
    // Android can reclaim the graphics context while the app is in the background.
    renderer.onLost = () => this.diagnostics.log('graphics:lost');
    renderer.onRestore = () => {
      this.showroom.restoreReflections();
      this.session?.restoreGraphics();
      this.diagnostics.log('graphics:restored');
    };
    this.exitApp = Capacitor.isNativePlatform() ? () => void this.confirmExit() : null;
    uiHooks.sound = (cue) => this.audio.cue(cue);
    const { musicVolume, sfxVolume } = save.data.settings;
    this.audio.setVolumes(musicVolume, sfxVolume);
    this.audio.setMusic('menu');
    this.input.onAction = (action) => {
      if (action === 'pause') this.pause();
      else if (action === 'reset') this.session?.reset();
      else this.session?.toggleCamera();
    };
    this.screens.onChange = (id) => {
      this.diagnostics.log('screen', id);
      if (id === 'menu') {
        this.showSelectedCar();
        this.showroom.setFraming(0.69, 0.57, 0.6);
      }
    };
    this.listen();
  }

  static async start(): Promise<App> {
    const save = await SaveManager.load(createStore());
    const canvas = element('gl') as HTMLCanvasElement;
    const renderer = new Renderer(canvas, resolveQuality(save.data.settings.quality));
    await document.fonts?.ready;
    const app = new App(renderer, save);
    app.openMenu();
    requestAnimationFrame(app.tick);
    if (save.notice) void app.screens.confirm({ title: 'Save data', body: save.notice, cancel: null });
    return app;
  }

  private listen(): void {
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('keydown', (e) => {
      // Escape during a race is handled (and marked) by the input controller.
      if (e.code === 'Escape' && !e.defaultPrevented) this.back();
    });
    window.addEventListener('resize', () => {
      this.renderer.resize(window.innerWidth, window.innerHeight);
      // Redraw at once; the menu and a paused race do not draw every frame.
      if (this.session) this.session.redraw();
      else this.showroom.render();
    });
    const background = (hidden: boolean) => {
      this.audio.setHidden(hidden);
      this.input.releaseAll();
      if (hidden) this.pause();
      else this.last = performance.now();
    };
    document.addEventListener('visibilitychange', () => background(document.hidden));
    window.addEventListener('blur', () => this.pause());
    window.matchMedia('(orientation: portrait) and (pointer: coarse)').addEventListener('change', (e) => {
      if (e.matches) this.pause();
    });
    window.addEventListener('error', (e) => this.diagnostics.log('error', e.message));
    window.addEventListener('unhandledrejection', (e) => this.diagnostics.log('error', String(e.reason)));
    if (Capacitor.isNativePlatform()) {
      void NativeApp.addListener('backButton', () => this.back());
      // Android's pause and resume also cover overlays that never fully hide the page.
      void NativeApp.addListener('pause', () => background(true));
      void NativeApp.addListener('resume', () => background(false));
    }
  }

  private back(): void {
    if (!this.screens.back() && this.screens.current?.id === 'menu') this.exitApp?.();
  }

  private async confirmExit(): Promise<void> {
    if (await this.screens.confirm({ title: 'Exit the game?', confirm: 'Exit' })) await NativeApp.exitApp();
  }

  private showSelectedCar(): void {
    const id = this.save.data.selectedCar;
    const owned = this.save.data.cars[id] ?? newCarSave(id);
    this.showroom.setCar({
      body: getVehicle(id).body, paint: owned.paint, decal: owned.decal, wheel: owned.wheel, spoiler: owned.spoiler, number: 7,
    });
  }

  // ---- screen flow ----

  private endSession(): void {
    this.session?.dispose();
    this.session = null;
  }

  openMenu(): void {
    this.endSession();
    this.audio.setMusic('menu');
    this.screens.show(mainMenu(this));
  }

  openPlay(): void {
    if (this.save.data.tutorialDone) {
      this.screens.push(playScreen(this));
      return;
    }
    void this.screens.confirm({
      title: 'First time here?', body: 'A two-minute drive teaches steering, braking, nitro and drifting.',
      confirm: 'Start tutorial', cancel: 'Skip',
    }).then((tutorial) => {
      if (tutorial === undefined) return;
      if (tutorial) this.startTutorial();
      else {
        void this.save.update((d) => (d.tutorialDone = true));
        this.screens.push(playScreen(this));
      }
    });
  }

  openCareer(): void {
    this.screens.push(careerScreen(this));
  }

  openGarage(): void {
    if (this.session) {
      this.openMenu();
    }
    this.screens.push(garageScreen(this, this.showroom));
  }

  openSettings(inRace: boolean): void {
    this.screens.push(settingsScreen(this, inRace));
  }

  openHowTo(): void {
    this.screens.push(howToScreen(this));
  }

  openCredits(): void {
    this.screens.push(creditsScreen(this));
  }

  startTutorial(): void {
    this.startRace(tutorialConfig());
  }

  changeSettings(change: (settings: Settings) => void): void {
    void this.save.update((d) => change(d.settings));
    const settings = this.save.data.settings;
    this.audio.setVolumes(settings.musicVolume, settings.sfxVolume);
    // A running race keeps its graphics preset until it is restarted.
    if (this.session) this.session.applySettings();
    else if (resolveQuality(settings.quality).tier !== this.renderer.profile.tier) this.renderer.setQuality(resolveQuality(settings.quality));
  }

  async resetProgress(): Promise<void> {
    const fresh = defaultSave();
    fresh.settings = structuredClone(this.save.data.settings);
    fresh.tutorialDone = true;
    await this.save.commit(fresh);
  }

  // ---- racing ----

  startRace(config: RaceConfig): void {
    void this.loadRace(config);
  }

  private async loadRace(config: RaceConfig): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.endSession();
    const screen = loadingScreen(config);
    this.screens.show(screen);
    this.audio.setMusic('off');
    this.diagnostics.log('race:loading', `${config.trackId} ${config.mode}`);
    const callbacks: SessionCallbacks = {
      pause: () => this.pause(),
      complete: (outcome) => this.showResults(outcome),
      tutorialFinished: () => this.finishTutorial('Tutorial complete. Good luck out there!'),
    };
    try {
      const quality = resolveQuality(this.save.data.settings.quality);
      if (quality.tier !== this.renderer.profile.tier) this.renderer.setQuality(quality);
      const deps = { renderer: this.renderer, save: this.save, audio: this.audio, input: this.input, diagnostics: this.diagnostics };
      this.session = await RaceSession.create(deps, config, callbacks, async (fraction, status) => {
        screen.progress(fraction, status);
        await nextPaint();
      });
      this.screens.show(this.session.screen);
      this.session.begin();
      this.last = performance.now();
      this.loading = false;
      if (document.hidden) this.pause();
    } catch (error) {
      this.loading = false;
      console.error(error);
      this.diagnostics.log('error', `track load: ${String(error)}`);
      this.openMenu();
      const retry = await this.screens.confirm({ title: 'Could not load the race', body: 'Something went wrong while loading.', confirm: 'Retry' });
      if (retry) this.startRace(config);
    }
  }

  pause(): void {
    const session = this.session;
    if (!session || session.paused || this.screens.current?.id !== 'race') return;
    if (session.sim.director.phase === 'complete') return;
    session.setPaused(true);
    this.diagnostics.log('race:paused');
    const tutorial = session.config.kind === 'tutorial';
    this.screens.push(pauseScreen({
      tutorial,
      resume: () => this.resume(),
      settings: () => this.openSettings(true),
      restart: () => void this.screens.confirm({
        title: tutorial ? 'Restart the tutorial?' : 'Restart race?', body: 'Progress in this attempt will be lost.', confirm: 'Restart',
      }).then((ok) => ok && this.restartRace()),
      quit: () => void this.screens.confirm({
        title: tutorial ? 'Skip the tutorial?' : 'Quit race?',
        body: tutorial ? 'You can replay it any time from Settings.' : 'Unfinished races earn no coins.',
        confirm: tutorial ? 'Skip' : 'Quit', danger: true,
      }).then((ok) => {
        if (!ok) return;
        if (tutorial) this.finishTutorial();
        else this.leaveRace();
      }),
    }));
  }

  private resume(): void {
    const session = this.session;
    if (!session?.paused) return;
    this.screens.pop();
    session.setPaused(false);
    this.last = performance.now();
    this.diagnostics.log('race:resumed');
  }

  private restartRace(): void {
    const session = this.session;
    if (!session) return;
    if (resolveQuality(this.save.data.settings.quality).tier !== this.renderer.profile.tier) {
      this.startRace(session.config);
      return;
    }
    this.screens.show(session.screen);
    session.restart();
    this.last = performance.now();
  }

  /** Back to where the race was started from. */
  private leaveRace(): void {
    const career = this.session?.config.kind === 'career';
    this.openMenu();
    if (career) this.openCareer();
  }

  private finishTutorial(message?: string): void {
    void this.save.update((d) => (d.tutorialDone = true));
    this.openMenu();
    if (message) this.screens.toast(message);
  }

  private showResults(outcome: RaceOutcome): void {
    const session = this.session;
    if (!session) return;
    const { config } = session;
    const next = config.eventId ? nextEvent(this.save.data, config.eventId) : null;
    this.audio.setMusic('menu');
    // Results can arrive while the pause menu is open (app switched away at the flag).
    this.screens.show(session.screen, resultsScreen(this, {
      config,
      ...outcome,
      retry: () => this.restartRace(),
      next: next ? () => this.startRace(careerConfig(next)) : null,
      menu: () => this.leaveRace(),
    }));
  }

  // ---- loop ----

  private readonly tick = (now: number): void => {
    requestAnimationFrame(this.tick);
    const elapsed = (now - this.last) / 1000;
    const dt = Math.min(0.1, Math.max(0, elapsed));
    this.last = now;
    if (document.hidden) return;
    const screen = this.screens.current?.id;
    if (this.renderer.contextLost) {
      this.pause();
      return;
    }
    if (this.session) {
      if (screen === 'race' || screen === 'results') {
        this.diagnostics.frame(elapsed * 1000);
        // Changing resolution clears the canvas, so it must happen before drawing.
        this.renderer.adapt(dt);
        this.session.frame(dt);
      }
    } else if (screen === 'menu' || screen === 'garage') {
      this.menuClock += dt;
      // The idle menu does not need 60 frames a second.
      if (screen === 'menu' && this.menuClock < 1 / 31) return;
      this.showroom.update(this.menuClock);
      this.showroom.render();
      this.menuClock = 0;
    }
  };

  /** Test and development access; never present in release builds. */
  debugHandle() {
    return {
      app: this,
      screens: this.screens,
      save: this.save,
      diagnostics: this.diagnostics,
      renderer: this.renderer,
      session: () => this.session,
    };
  }
}
