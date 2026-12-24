/** Draws a RaceSim: scenery, cars and effects. Holds no game rules. */
import * as THREE from 'three';
import { getVehicle } from '../config/vehicles';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import type { RaceSim, SimEvent } from '../race/simulation';
import type { Settings } from '../save/schema';
import type { Vehicle } from '../vehicle/physics';
import { CameraRig, type CameraTarget } from './cameraRig';
import { WHEEL_RADIUS, createCar, type CarModel } from './carModel';
import { Particles, SkidMarks, SpeedLines } from './effects';
import { buildEnvironment, createReflectionMap, type Environment } from './environment';
import { disposeTree, type Renderer } from './renderer';
import { buildTrack } from './trackMesh';

export type Progress = (fraction: number, status: string) => Promise<void>;

interface CarView {
  model: CarModel;
  spin: number;
  roll: number;
  pitch: number;
  smokeClock: number;
}

/** Metres the start-of-race camera settle starts from. */
const SETTLE_BACK = 2.6;
const SETTLE_LIFT = 1.1;

const DUST: Record<string, number> = { grass: 0x8c8660, sand: 0xd8b57a, dirt: 0x8a6f55, concrete: 0x9a9ca0 };

export class RaceView {
  readonly scene = new THREE.Scene();
  readonly rig: CameraRig;
  private reflections: THREE.WebGLRenderTarget;
  private readonly cars: CarView[] = [];
  private readonly smoke: Particles;
  private readonly sparks: Particles;
  private readonly skids = new SkidMarks();
  private readonly speedLines = new SpeedLines();
  private readonly target: CameraTarget = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, u: 0, trackIndex: 0, nitro: false };
  private readonly focus = new THREE.Vector3();
  private time = 0;
  /** Time left in the start-of-race camera settle, or 0 when there is none. */
  private settle = 0;
  private settleSeconds = 1;
  speedEffects = true;

  private constructor(
    private readonly renderer: Renderer,
    private sim: RaceSim,
    private readonly environment: Environment,
  ) {
    const quality = renderer.profile;
    const style = environment.style;
    this.reflections = createReflectionMap(renderer.gl, style);
    this.scene.environment = this.reflections.texture;
    this.scene.environmentIntensity = 0.8;
    this.scene.fog = new THREE.Fog(style.fog.color, style.fog.near, Math.min(style.fog.far, quality.drawDistance));
    renderer.gl.toneMappingExposure = style.exposure;
    this.scene.add(environment.group);
    this.smoke = new Particles(quality.particles, false);
    this.sparks = new Particles(Math.round(quality.particles / 3), true);
    this.scene.add(this.smoke.points, this.sparks.points, this.skids.mesh);
    this.rig = new CameraRig(sim.track);
    this.rig.shakeScale = quality.tier === 'low' ? 0.5 : 1;
    this.rig.camera.add(this.speedLines.lines);
    this.scene.add(this.rig.camera);
  }

  /** Builds in stages so the loading screen can report progress between them. */
  static async create(renderer: Renderer, sim: RaceSim, settings: Settings, progress: Progress): Promise<RaceView> {
    await progress(0.25, 'Building the landscape…');
    const environment = buildEnvironment(sim.track, renderer.profile);
    const view = new RaceView(renderer, sim, environment);
    await progress(0.55, 'Laying the circuit…');
    view.scene.add(buildTrack(sim.track, environment.style));
    await progress(0.75, 'Preparing the cars…');
    view.addCars();
    view.applySettings(settings);
    view.resize();
    view.restart(sim);
    await progress(0.9, 'Warming up the graphics…');
    await renderer.gl.compileAsync(view.scene, view.rig.camera);
    return view;
  }

  private addCars(): void {
    const quality = this.renderer.profile;
    let rival = 2;
    for (const setup of this.sim.setups) {
      const model = createCar(
        {
          body: getVehicle(setup.carId).body, paint: setup.paint, decal: setup.decal, wheel: setup.wheel ?? 'stock',
          spoiler: setup.spoiler ?? 'stock', number: setup.isPlayer ? 7 : rival++,
        },
        { clearcoat: quality.clearcoat, shadows: quality.shadows, headlights: this.environment.style.headlights },
      );
      this.scene.add(model.root);
      this.cars.push({ model, spin: 0, roll: 0, pitch: 0, smokeClock: 0 });
    }
  }

  /** Puts the view at the start of a new race with the same grid. */
  restart(sim: RaceSim): void {
    this.sim = sim;
    this.smoke.clear();
    this.sparks.clear();
    this.skids.clear();
    for (const car of this.cars) car.roll = car.pitch = car.spin = 0;
    this.update(1, 0, []);
    this.rig.snap(this.cameraTarget(1));
  }

  /**
   * Start-of-race flourish: for a moment the camera sits a little further back
   * and higher than the chase rig puts it, and eases down to exactly that pose.
   * Camera transform only. Returns the function that ends it early.
   */
  startSettle(seconds = 1.6): () => void {
    this.settleSeconds = Math.max(0.01, seconds);
    this.settle = this.settleSeconds;
    return () => {
      this.settle = 0;
    };
  }

  applySettings(settings: Settings): void {
    this.rig.mode = settings.cameraMode;
    this.rig.shakeEnabled = settings.cameraShake;
    this.rig.speedEffects = settings.speedEffects;
    this.speedEffects = settings.speedEffects;
  }

  restoreReflections(): void {
    this.reflections.dispose();
    this.reflections = createReflectionMap(this.renderer.gl, this.environment.style);
    this.scene.environment = this.reflections.texture;
  }

  resize(): void {
    this.rig.resize(window.innerWidth / Math.max(1, window.innerHeight));
  }

  private cameraTarget(alpha: number): CameraTarget {
    const car = this.sim.player;
    const t = this.target;
    t.x = lerp(car.prevX, car.x, alpha);
    t.y = lerp(car.prevY, car.y, alpha);
    t.z = lerp(car.prevZ, car.z, alpha);
    t.yaw = car.prevYaw + wrapAngle(car.yaw - car.prevYaw) * alpha;
    t.vx = car.vx;
    t.vz = car.vz;
    t.u = car.u;
    t.trackIndex = car.trackIndex;
    t.nitro = car.nitroActive;
    return t;
  }

  private updateCar(index: number, vehicle: Vehicle, view: CarView, alpha: number, dt: number): void {
    const { model } = view;
    const x = lerp(vehicle.prevX, vehicle.x, alpha);
    const y = lerp(vehicle.prevY, vehicle.y, alpha);
    const z = lerp(vehicle.prevZ, vehicle.z, alpha);
    const yaw = vehicle.prevYaw + wrapAngle(vehicle.yaw - vehicle.prevYaw) * alpha;
    model.root.position.set(x, y, z);
    model.root.rotation.set(-Math.atan(vehicle.slopeForward), yaw, 0, 'YXZ');
    // Blink while the respawn protection is active.
    model.root.visible = !this.sim.isGhost(index) || Math.floor(this.time * 9) % 2 === 0;

    view.roll = damp(view.roll, clamp(-vehicle.latAccel * 0.0042, -0.055, 0.055), 8, dt);
    view.pitch = damp(view.pitch, clamp(-vehicle.longAccel * 0.0028, -0.035, 0.035), 8, dt);
    const bumpy = vehicle.surface === 'asphalt' || vehicle.surface === 'wet' ? 0 : Math.min(1, vehicle.speed / 20);
    model.chassis.rotation.set(view.pitch, 0, view.roll);
    model.chassis.position.y = Math.sin(this.time * 37 + index) * 0.022 * bumpy;

    view.spin = (view.spin + (vehicle.u / WHEEL_RADIUS) * dt) % (Math.PI * 2);
    for (const wheel of model.wheels) {
      wheel.spin.rotation.x = view.spin;
      if (wheel.front) wheel.steer.rotation.y = -vehicle.steer * 0.46 / (1 + Math.abs(vehicle.u) / 60);
    }
    model.tail.emissiveIntensity = vehicle.brakeOut > 0.1 && !vehicle.reversing ? 3.2 : 0.9;
    model.reverse.emissiveIntensity = vehicle.reversing ? 2.2 : 0;
    for (const flame of model.flames) {
      flame.visible = vehicle.nitroActive;
      if (flame.visible) flame.scale.set(1, 1, 0.8 + Math.random() * 0.6);
    }
    this.emit(index, vehicle, view, x, y, z, yaw, dt);
  }

  private emit(index: number, vehicle: Vehicle, view: CarView, x: number, y: number, z: number, yaw: number, dt: number): void {
    const speed = vehicle.speed;
    const onTarmac = vehicle.surface === 'asphalt' || vehicle.surface === 'wet' || vehicle.surface === 'kerb';
    const sliding = vehicle.drifting || (vehicle.wheelspin && speed < 14) || (vehicle.brakeOut > 0.85 && speed > 18);
    const near = this.rig.camera.position.distanceToSquared(view.model.root.position) < 90 * 90;
    view.smokeClock += dt;
    const puff = near && view.smokeClock > 0.028;
    if (puff) view.smokeClock = 0;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    view.model.rearContacts.forEach((contact, side) => {
      const wx = x + contact.x * cos + contact.z * sin;
      const wz = z - contact.x * sin + contact.z * cos;
      const key = index * 2 + side;
      if (onTarmac && sliding) this.skids.add(key, wx, y, wz);
      else this.skids.lift(key);
      if (!puff) return;
      const jx = (Math.random() - 0.5) * 1.2;
      const jz = (Math.random() - 0.5) * 1.2;
      if (onTarmac) {
        if (vehicle.surface === 'wet' && speed > 12) {
          this.smoke.emit(wx, y + 0.2, wz, vehicle.vx * 0.35 + jx, 1.1, vehicle.vz * 0.35 + jz, 0.5, 0.5, 1.8, 0xcfd8e6, 0.3);
        } else if (sliding && (vehicle.drifting || vehicle.wheelspin)) {
          this.smoke.emit(wx, y + 0.25, wz, vehicle.vx * 0.15 + jx, 0.9, vehicle.vz * 0.15 + jz, 0.9, 0.55, 2.4, 0xd8dbe0, 0.34);
        }
      } else if (speed > 4) {
        this.smoke.emit(wx, y + 0.2, wz, vehicle.vx * 0.2 + jx * 2, 1.4, vehicle.vz * 0.2 + jz * 2, 0.8, 0.5, 2.3, DUST[vehicle.surface] ?? 0x999999, 0.5);
      }
    });
  }

  private burst(x: number, y: number, z: number, strength: number): void {
    const count = Math.min(26, 6 + Math.round(strength * 2));
    for (let i = 0; i < count; i++) {
      this.sparks.emit(
        x, y, z, (Math.random() - 0.5) * 11, Math.random() * 5, (Math.random() - 0.5) * 11,
        0.25 + Math.random() * 0.35, 0.22, 0.04, Math.random() > 0.4 ? 0xffc35a : 0xfff1c4, 1, 14,
      );
    }
  }

  handle(events: readonly SimEvent[]): void {
    const player = this.sim.playerIndex;
    for (const e of events) {
      if (e.type === 'wall') {
        this.burst(e.x, e.y, e.z, e.speed);
        if (e.racer === player) this.rig.shake(clamp(e.speed / 22, 0.1, 0.8));
      } else if (e.type === 'crash') {
        this.burst(e.x, e.y, e.z, e.speed);
        if (e.a === player || e.b === player) this.rig.shake(clamp(e.speed / 20, 0.1, 0.7));
      } else if (e.type === 'nitroStart' && e.racer === player) {
        this.rig.shake(0.25);
      }
    }
  }

  update(alpha: number, dt: number, events: readonly SimEvent[]): void {
    this.time += dt;
    this.handle(events);
    this.sim.vehicles.forEach((vehicle, i) => this.updateCar(i, vehicle, this.cars[i]!, alpha, dt));
    const target = this.cameraTarget(alpha);
    this.rig.update(target, dt);
    if (this.settle > 0) {
      // Blend an extra offset onto the rig's own pose; at zero it is exactly the rig's pose.
      this.settle = Math.max(0, this.settle - dt);
      const w = (this.settle / this.settleSeconds) ** 3;
      const camera = this.rig.camera;
      camera.translateZ(SETTLE_BACK * w);
      camera.position.y += SETTLE_LIFT * w;
    }
    const player = this.sim.player;
    const fast = clamp((player.speed - 38) / 30, 0, 1);
    this.speedLines.update(this.speedEffects ? Math.max(fast * 0.6, player.nitroActive ? 1 : 0) : 0, Math.max(40, player.speed), dt);
    this.focus.set(target.x, target.y, target.z);
    this.environment.update(this.rig.camera, this.focus, this.time, dt);
    const height = this.renderer.gl.domElement.height;
    this.smoke.setViewport(height, this.rig.camera.fov);
    this.sparks.setViewport(height, this.rig.camera.fov);
    this.smoke.update(dt);
    this.sparks.update(dt);
  }

  render(): void {
    this.renderer.render(this.scene, this.rig.camera);
  }

  dispose(): void {
    disposeTree(this.scene);
    this.reflections.dispose();
    this.environment.sun.shadow.map?.dispose();
    this.scene.clear();
  }
}
