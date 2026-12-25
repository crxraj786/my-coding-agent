/** Owns the services, the screen flow and the frame loop. */
import { App as NativeApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { AudioManager } from '../audio/audioManager';
import type { RealCarId } from '../config/realCars';
import { getVehicle } from '../config/vehicles';
import { InputController } from '../input/inputController';
import { careerConfig, tutorialConfig, type RaceConfig } from '../race/setup';
import { reducedMotion } from '../ui/anim';
import { detectTier, resolveQuality } from '../render/quality';
import { Renderer } from '../render/renderer';
import { Showroom } from '../render/showroom';
import { CarShowroom } from '../render/carShowroom';
import { SaveManager } from '../save/saveManager';
import { createStore } from '../save/storage';
import { defaultSave, newCarSave, type Settings } from '../save/schema';
import type { UiContext } from '../ui/context';
import { uiHooks } from '../ui/dom';
import { collectionScreen } from '../ui/collectionScreen';
import { garageScreen } from '../ui/garageScreen';
import {
  careerScreen, creditsScreen, howToScreen, mainMenu, nextEvent, playScreen, settingsScreen,
} from '../ui/menuScreens';
import { loadingScreen, pauseScreen, resultsScreen } from '../ui/raceScreens';
import { ScreenManager } from '../ui/screenManager';
import { introScreen, introSeen } from '../ui/introScreen';
import { Diagnostics } from './diagnostics';
import { RaceSession, type RaceOutcome, type SessionCallbacks } from './raceSession';

/** The weights the interface is set in. These are the files main.ts imports. */
function loadUiFonts(): void {
  if (!document.fonts) return;
  const display = "'Rajdhani', 'Barlow', system-ui, sans-serif";
  const body = "'Barlow', system-ui, sans-serif";
  for (const font of [`600 16px ${display}`, `700 16px ${display}`, `400 16px ${body}`, `600 16px ${body}`]) {
    document.fonts.load(font, 'LR Car Racing 3D').catch(() => undefined);
  }
}

/** Lets the browser paint before the next heavy loading step. */
const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => window.setTimeout(resolve, 0)));

const element = (id: string) => document.getElementById(id)!;

/** Minimum time the start-up splash stays up, so it never flashes for a single frame. */
const SPLASH_MIN_MS = 900;
const SPLASH_FADE_MS = 400;
const FADE_OUT_MS = 180;
/** Where the showroom car sits behind the main menu: fractions of the viewport, and the width it has. */
const MENU_FRAMING_X = 0.69;
const MENU_FRAMING_Y = 0.57;
const MENU_FRAMING_ROOM = 0.6;

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function removeSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash) return;
  splash.classList.add('done');
  window.setTimeout(() => splash.remove(), 420);
}

export class App implements UiContext {
  readonly screens = new ScreenManager(element('ui'), element('modal'), element('toast'), {
    onChange: (id) => this.screenShown(id),
  });
  readonly deviceTier = detectTier();
  readonly version = __APP_VERSION__;
  readonly exitApp: (() => void) | null;
  private readonly audio = new AudioManager();
  private readonly input = new InputController();
  private readonly diagnostics = new Diagnostics();
  private readonly showroom: Showroom;
  /**
   * The 15-car model showroom. Built the first time it is opened, never at start-up,
   * so it adds nothing to the cold start of the game.
   */
  private carShowroom: CarShowroom | null = null;
  /** The quality tier the cached showroom was built for; it is rebuilt if that changes. */
  private carShowroomLow: boolean | null = null;
  private session: RaceSession | null = null;
  private loading = false;
  /** True while the start-up splash still covers the screen, so the 3D scene need not be drawn. */
  private covered = false;

  /**
   * Lets the 3D scene be drawn and draws its first frame, behind whatever is covering it.
   * The player's car is built first, so that first picture is of the car and not of an empty
   * turntable, and so the menu has nothing expensive left to do once it appears.
   */
  private revealScene(): void {
    this.covered = false;
    if (this.renderer.contextLost) return;
    this.showSelectedCar();
    this.showroom.setFraming(MENU_FRAMING_X, MENU_FRAMING_Y, MENU_FRAMING_ROOM);
    this.showroom.update(1 / 60);
    this.showroom.render();
  }
  private last = performance.now();
  private menuClock = 0;
  /** Puts the showroom camera back after the launch intro, while it is playing. */
  private endIntroCamera: (() => void) | null = null;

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
    this.listen();
  }

  static async start(): Promise<App> {
    const boot = performance.now();
    const save = await SaveManager.load(createStore());
    const canvas = element('gl') as HTMLCanvasElement;
    const renderer = new Renderer(canvas, resolveQuality(save.data.settings.quality));
    // The UI fonts are requested (they are part of the build) and loaded while the 3D scene is prepared.
    // The first screen then waits for them behind the start-up splash, so text never changes style on screen.
    loadUiFonts();
    await document.fonts?.ready;
    const app = new App(renderer, save);
    // The first screen appears once the splash has had a moment to be seen, so nothing flashes in between.
    // While the splash still covers the screen the 3D scene is not drawn: nobody can see it, and on
    // a slow device those frames would hold the first screen back for several seconds.
    app.covered = true;
    const gate = wait(Math.max(0, SPLASH_MIN_MS - (performance.now() - boot))).then(() => {
      // The first picture is drawn while the splash is still up, so the canvas is never seen empty
      // between the splash and the first screen.
      app.revealScene();
      removeSplash();
      return wait(SPLASH_FADE_MS);
    });
    app.screens.holdFirstScreen(gate);
    app.openMenu();
    app.applyTier();
    // Cinematic intro only in shipped (production) builds; tests and development stay deterministic.
    if (import.meta.env.PROD && !introSeen()) app.playIntro();
    requestAnimationFrame(app.tick);
    void gate.then(() => {
      if (save.notice) void app.screens.confirm({ title: 'Save data', body: save.notice, cancel: null });
    });
    return app;
  }

  /** First launch of a build: the cinematic logo reveal. Presentation only. */
  private playIntro(): void {
    if (this.endIntroCamera) return;
    this.endIntroCamera = this.showroom.beginIntro();
    const finish = () => {
      this.endIntroCamera?.();
      this.endIntroCamera = null;
    };
    this.screens.push(introScreen(this, finish));
  }

  private screenShown(id: string): void {
    this.diagnostics.log('screen', id);
    if (id === 'menu') {
      this.showSelectedCar();
      this.showroom.setFraming(MENU_FRAMING_X, MENU_FRAMING_Y, MENU_FRAMING_ROOM);
    }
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
      else if (!this.covered) this.showroom.render();
      if (this.carShowroom && this.screens.current?.id === 'collection') this.carShowroom.render();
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
    const fade = this.screens.current?.id === 'results';
    const leave = () => {
      this.endSession();
      this.audio.setMusic('menu');
      this.screens.show(mainMenu(this));
    };
    if (fade) this.screens.transition(leave);
    else leave();
  }

  openPlay(): void {
    if (this.save.data.tutorialDone) {
      this.screens.transition(() => this.screens.push(playScreen(this)));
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

  /**
   * The 15-car model showroom. Presentation only: it reads no save data and changes
   * nothing about the cars the player owns, their stats, their price or their physics.
   */
  openShowroom(startId?: RealCarId): void {
    // Rebuilt when the quality tier has changed, so the low-quality fallback always applies.
    const lowDetail = this.renderer.profile.tier === 'low';
    if (this.carShowroom && this.carShowroomLow !== lowDetail) {
      this.carShowroom.dispose();
      this.carShowroom = null;
    }
    if (!this.carShowroom) {
      this.carShowroom = new CarShowroom(this.renderer, { lowDetail });
      this.carShowroomLow = lowDetail;
    }
    this.screens.push(collectionScreen(this, this.carShowroom, startId));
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
    this.applyTier();
  }

  /** Surfaces the active quality tier to CSS so heavy flourishes can be scaled down. */
  private applyTier(): void {
    const ui = document.getElementById('ui');
    if (ui) ui.dataset.tier = this.renderer.profile.tier;
  }

  async resetProgress(): Promise<void> {
    const fresh = defaultSave();
    fresh.settings = structuredClone(this.save.data.settings);
    fresh.tutorialDone = true;
    await this.save.commit(fresh);
  }

  // ---- racing ----

  startRace(config: RaceConfig): void {
    // A second tap while a race is already on its way is ignored.
    if (this.loading || this.screens.visibleId === 'loading') return;
    this.screens.transition(() => void this.loadRace(config));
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
      // The grid settles into view once the race screen is up. Camera and HUD fades only.
      if (!reducedMotion()) {
        this.session.hud.intro(FADE_OUT_MS + 100);
        this.session.settleCamera(1.6);
      }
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
    } else if (screen === 'collection' && this.carShowroom) {
      // The model showroom draws on its own; the menu's showroom stays idle meanwhile.
      if (this.renderer.contextLost) return;
      this.carShowroom.update(dt);
      this.carShowroom.render();
    } else if ((screen === 'menu' || screen === 'garage' || screen === 'intro') && !this.covered) {
      this.menuClock += dt;
      // The idle menu does not need 60 frames a second.
      if (screen === 'menu' && this.menuClock < 1 / 31) return;
      // A frozen canvas (context lost, or nothing to see behind a solid screen) needs no redraws.
      // The showroom always keeps drawing: the car turns slowly and continuously on the menu, and a
      // canvas that stops being drawn reads back as empty on Android.
      if (this.renderer.contextLost) return;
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
