/** One race from the grid to the flag: simulation, view, HUD, sound and rewards. */
import * as THREE from 'three';
import type { AudioManager, RivalSound } from '../audio/audioManager';
import { getVehicle } from '../config/vehicles';
import { formatTime, ordinal } from '../core/math';
import { settleRace } from '../economy/economy';
import type { InputController } from '../input/inputController';
import type { Reward, TimeTargets } from '../race/rewards';
import { buildRacers, type RaceConfig } from '../race/setup';
import { RaceSim, SIM_DT, type RaceResult, type SimEvent } from '../race/simulation';
import { computeTimeTargets } from '../race/targets';
import { RaceView, type Progress } from '../render/raceView';
import type { Renderer } from '../render/renderer';
import type { SaveManager } from '../save/saveManager';
import type { SaveData } from '../save/schema';
import type { Track } from '../track/track';
import { Hud, type Dot } from '../ui/hud';
import type { Screen } from '../ui/screenManager';
import { loadTrack } from '../ui/trackPreview';
import type { DriverInput } from '../vehicle/physics';
import type { Diagnostics } from './diagnostics';
import { Tutorial } from './tutorial';

export interface SessionDeps {
  renderer: Renderer;
  save: SaveManager;
  audio: AudioManager;
  input: InputController;
  diagnostics: Diagnostics;
}

export interface RaceOutcome {
  result: RaceResult;
  reward: Reward;
  targets?: TimeTargets;
  newBestLap: boolean;
  newBestTime: boolean;
  /** Save as it was before the reward, to announce unlocks. */
  before: Readonly<SaveData>;
}

export interface SessionCallbacks {
  pause(): void;
  complete(outcome: RaceOutcome): void;
  tutorialFinished(): void;
}

const HARD_SURFACES = new Set(['asphalt', 'wet', 'kerb', 'concrete']);

function createSim(data: Readonly<SaveData>, config: RaceConfig, track: Track): RaceSim {
  return new RaceSim({
    track, mode: config.mode, laps: config.laps, difficulty: config.difficulty,
    racers: buildRacers(data, config), seed: Math.floor(Math.random() * 1e9),
  });
}

export class RaceSession {
  readonly hud: Hud;
  readonly screen: Screen;
  sim: RaceSim;
  paused = false;
  private readonly tutorial: Tutorial | null = null;
  private accumulator = 0;
  private pending: SimEvent[] = [];
  private settled = false;
  private stuckTime = 0;
  private readonly right = new THREE.Vector3();
  private cancelSettle: (() => void) | null = null;

  private constructor(
    readonly config: RaceConfig,
    private readonly deps: SessionDeps,
    private readonly view: RaceView,
    sim: RaceSim,
    private readonly targets: TimeTargets | undefined,
    private readonly callbacks: SessionCallbacks,
  ) {
    this.sim = sim;
    this.hud = new Hud({
      mode: config.mode,
      track: sim.track,
      settings: deps.save.data.settings,
      onPause: () => callbacks.pause(),
      onReset: () => this.reset(),
      onCamera: () => this.toggleCamera(),
    });
    if (config.kind === 'tutorial') {
      this.tutorial = new Tutorial(() => callbacks.tutorialFinished());
      this.hud.element.append(this.tutorial.element);
      this.hud.element.classList.add('tutorial-active');
    }
    this.screen = {
      id: 'race',
      element: this.hud.element,
      onBack: () => {
        callbacks.pause();
        return true;
      },
    };
    deps.input.attach(this.hud.controls);
    this.applySettings();
  }

  static async create(deps: SessionDeps, config: RaceConfig, callbacks: SessionCallbacks, progress: Progress): Promise<RaceSession> {
    await progress(0.08, 'Mapping the route…');
    const track = loadTrack(config.trackId);
    const sim = createSim(deps.save.data, config, track);
    const targets = config.mode === 'timetrial'
      ? computeTimeTargets(track, config.rivalCar ?? deps.save.data.selectedCar, config.laps) : undefined;
    const view = await RaceView.create(deps.renderer, sim, deps.save.data.settings, progress);
    await progress(1, 'Ready');
    return new RaceSession(config, deps, view, sim, targets, callbacks);
  }

  /** Starts sound and input; the countdown runs from the first frame. */
  begin(): void {
    const { audio } = this.deps;
    this.endSettle();
    audio.startRace(getVehicle(this.sim.setups[this.sim.playerIndex]!.carId).engine.pitch);
    audio.setMusic('race');
    this.paused = false;
    this.deps.input.enabled = true;
    this.deps.diagnostics.log('race:countdown', `${this.config.trackId} ${this.config.mode}`);
  }

  /** Start-of-race camera flourish. Presentation only; never affects the countdown. */
  settleCamera(seconds: number): void {
    this.endSettle();
    this.cancelSettle = this.view.startSettle(seconds);
  }

  private endSettle(): void {
    this.cancelSettle?.();
    this.cancelSettle = null;
  }

  applySettings(): void {
    const settings = this.deps.save.data.settings;
    this.deps.input.autoAccelerate = settings.autoAccelerate;
    this.sim.player.assists = { steering: settings.steeringAssist, stability: settings.stabilityAssist };
    this.view.applySettings(settings);
    this.hud.applySettings(settings);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.deps.input.enabled = !paused && !this.playerFinished;
    this.deps.input.releaseAll();
    if (paused) this.deps.audio.quietRace();
  }

  private get playerRacer() {
    return this.sim.director.racers[this.sim.playerIndex]!;
  }

  private get playerFinished(): boolean {
    return this.playerRacer.finished;
  }

  reset(): void {
    if (!this.paused && !this.playerFinished) this.sim.reset(this.sim.playerIndex, this.pending);
  }

  toggleCamera(): void {
    const mode = this.deps.save.data.settings.cameraMode === 'chase' ? 'close' : 'chase';
    void this.deps.save.update((d) => (d.settings.cameraMode = mode));
    this.applySettings();
  }

  /** Saves what an unfinished race may keep (best lap); finished runs are paid. */
  private bank(): RaceOutcome | null {
    if (this.settled || this.config.kind === 'tutorial') return null;
    this.settled = true;
    const result = this.sim.result();
    const before = this.deps.save.data;
    const settlement = settleRace(before, result, this.config.eventId, this.targets);
    void this.deps.save.commit(settlement.data);
    return { result, reward: settlement.reward, targets: this.targets, newBestLap: settlement.newBestLap, newBestTime: settlement.newBestTime, before };
  }

  restart(): void {
    this.bank();
    this.sim = createSim(this.deps.save.data, this.config, this.sim.track);
    this.view.restart(this.sim);
    this.settled = false;
    this.accumulator = 0;
    this.pending = [];
    this.stuckTime = 0;
    this.hud.message('', 'info', 0.01);
    this.hud.hint(null);
    this.tutorial?.restart();
    this.applySettings();
    this.begin();
  }

  frame(dt: number): void {
    if (this.paused) return;
    const input = this.deps.input.read();
    this.accumulator = Math.min(this.accumulator + dt, SIM_DT * 12);
    const events = this.pending;
    this.pending = [];
    while (this.accumulator >= SIM_DT) {
      events.push(...this.sim.step(input));
      this.accumulator -= SIM_DT;
    }
    this.view.update(this.accumulator / SIM_DT, dt, events);
    this.handle(events);
    this.updateAudio(input);
    this.updateHud(input, dt);
    this.tutorial?.update(this.sim, input, dt);
    this.view.render();
  }

  restoreGraphics(): void {
    this.view.restoreReflections();
    if (this.paused) this.redraw();
  }

  /** Redraws the frozen scene, e.g. after a resize while paused. */
  redraw(): void {
    this.view.resize();
    this.view.render();
  }

  private vibrate(milliseconds: number): void {
    if (this.deps.save.data.settings.vibration) navigator.vibrate?.(Math.round(milliseconds));
  }

  private handle(events: readonly SimEvent[]): void {
    const { audio, diagnostics } = this.deps;
    const player = this.sim.playerIndex;
    const tracker = this.playerRacer.tracker;
    for (const event of events) {
      switch (event.type) {
        case 'count':
          this.hud.countdown(event.value);
          audio.cue('count');
          break;
        case 'go':
          this.endSettle();
          this.hud.countdown('GO');
          audio.cue('go');
          diagnostics.log('race:racing');
          break;
        case 'lap':
          if (event.racer !== player || this.playerFinished) break;
          audio.cue('lap');
          if (this.config.mode !== 'free' && tracker.laps === this.config.laps - 1) {
            this.hud.message(`FINAL LAP · ${formatTime(event.time)}`, event.best ? 'best' : 'info', 2.6);
          } else {
            this.hud.message(`${event.best && tracker.laps > 1 ? 'BEST LAP' : 'LAP'} ${formatTime(event.time)}`, event.best ? 'best' : 'info');
          }
          break;
        case 'finish':
          if (event.racer !== player) break;
          audio.cue('finish');
          this.hud.message(this.config.mode === 'circuit' ? `FINISH · ${ordinal(event.position)}` : 'FINISH!', 'finish', 3);
          this.deps.input.enabled = false;
          this.deps.input.releaseAll();
          diagnostics.log('race:finished', formatTime(event.time));
          break;
        case 'complete': {
          audio.stopRace();
          diagnostics.log('race:results');
          const outcome = this.bank();
          if (outcome) this.callbacks.complete(outcome);
          break;
        }
        case 'wall':
          if (event.racer !== player) break;
          audio.impact(event.speed);
          if (event.speed > 3) this.vibrate(Math.min(70, 12 + event.speed * 3));
          break;
        case 'crash':
          if (event.a !== player && event.b !== player) break;
          audio.impact(event.speed);
          if (event.speed > 2) this.vibrate(Math.min(60, 10 + event.speed * 3));
          break;
        case 'nitroStart':
          if (event.racer === player) audio.nitroStart();
          break;
        case 'shift':
          if (event.racer === player && event.up) audio.shift();
          break;
        case 'reset':
          if (event.racer !== player) break;
          audio.cue('reset');
          this.stuckTime = 0;
          this.hud.message('Back on track', 'info', 1.4);
          break;
        case 'drift':
          this.hud.message(`+${event.points} drift`, 'drift', 1.2);
          break;
      }
    }
  }

  private updateAudio(input: DriverInput): void {
    if (this.settled) return;
    const car = this.sim.player;
    const waiting = this.sim.director.phase === 'countdown';
    this.right.setFromMatrixColumn(this.view.rig.camera.matrixWorld, 0);
    const rivals: RivalSound[] = this.sim.vehicles
      .map((v, i) => ({ v, i, distance: Math.hypot(v.x - car.x, v.z - car.z) }))
      .filter((r) => r.i !== this.sim.playerIndex)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 2)
      .map(({ v, i, distance }) => ({
        distance,
        pan: ((v.x - car.x) * this.right.x + (v.z - car.z) * this.right.z) / Math.max(distance, 4),
        rpm: v.rpm,
        pitch: getVehicle(this.sim.setups[i]!.carId).engine.pitch,
      }));
    this.deps.audio.updateRace({
      rpm: waiting ? 0.2 + input.throttle * 0.55 : car.rpm,
      throttle: waiting ? input.throttle : car.throttleOut,
      nitro: car.nitroActive,
      speed: car.speed,
      skid: car.drifting ? 1 : car.wheelspin ? 0.6 : car.brakeOut > 0.85 && car.speed > 18 ? 0.45 : 0,
      offroad: !HARD_SURFACES.has(car.surface),
      kerb: car.surface === 'kerb',
    }, rivals);
  }

  private medalInReach(time: number): string | null {
    const targets = this.targets;
    if (!targets) return null;
    const medal = (['gold', 'silver', 'bronze'] as const).find((m) => time <= targets[m]);
    return medal ? `${medal[0]!.toUpperCase()}${medal.slice(1)} ${formatTime(targets[medal])}` : 'No medal';
  }

  private updateHud(input: DriverInput, dt: number): void {
    const car = this.sim.player;
    const racer = this.playerRacer;
    const director = this.sim.director;
    const time = racer.finishTime ?? director.time;
    const wrongFor = racer.tracker.wrongWayTime;
    const stuck = director.phase === 'racing' && car.speed < 1.5 && input.throttle > 0;
    this.stuckTime = stuck ? this.stuckTime + dt : 0;
    this.hud.hint(this.stuckTime > 2.5 || wrongFor > 4 ? 'Stuck? Press the reset button to get back on the road' : null);
    const dots: Dot[] = this.sim.vehicles.map((v, i) => ({ x: v.x, z: v.z, isPlayer: i === this.sim.playerIndex }));
    this.hud.update({
      time,
      lapTime: racer.finished ? racer.tracker.lapTimes[racer.tracker.lapTimes.length - 1] ?? 0 : time - racer.tracker.currentLapStart,
      lap: this.config.mode === 'free' ? racer.tracker.laps + 1 : Math.min(racer.tracker.laps + 1, this.config.laps),
      laps: this.config.laps,
      position: racer.position,
      racers: this.sim.vehicles.length,
      speedKmh: Math.round(car.speed * 3.6),
      gear: car.gear,
      reversing: car.reversing,
      rpm: car.rpm,
      nitro: car.nitro,
      nitroActive: car.nitroActive,
      bestLap: racer.tracker.bestLap,
      target: this.medalInReach(time),
      wrongWay: wrongFor > 0.8,
      driftRun: this.sim.driftRun,
    }, dots, dt);
  }

  /** Ends the race early or after results, and frees the scene. */
  dispose(): void {
    this.bank();
    this.deps.input.enabled = false;
    this.deps.input.attach(null);
    this.deps.audio.stopRace();
    this.view.dispose();
  }
}
