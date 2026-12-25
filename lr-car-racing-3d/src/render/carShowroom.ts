/**
 * The model showroom for the 15-car collection.
 *
 * A separate scene from `showroom.ts` (which still drives the menu and the garage's own
 * six playable cars, untouched). It renders through the same existing `Renderer`, so no
 * new WebGL context is created and the engine and renderer architecture are unchanged.
 *
 * Presentation only: nothing here reads or writes game state, save data, physics or economy.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getRealCar, type RealCarId } from '../config/realCars';
import { clamp, damp } from '../core/math';
import { createHologram, createRealCarModel, disposeRealCarModel, type Hologram, type RealCarModel } from './realCarModels';
import { disposeTree, type Renderer } from './renderer';
import { canvas, radialTexture, texture } from './textures';

/** The inspection angles the PRD requires for every car. */
export type ShowAngle = 'front' | 'rear' | 'left' | 'right' | 'top' | 'front34' | 'rear34' | 'detail';

/** Yaw and pitch, in radians, and a distance multiplier, for each required view. */
const ANGLE_VIEWS: Record<ShowAngle, { yaw: number; pitch: number; zoom: number }> = {
  front: { yaw: 0, pitch: 0.06, zoom: 1 },
  rear: { yaw: Math.PI, pitch: 0.06, zoom: 1 },
  left: { yaw: -Math.PI / 2, pitch: 0.05, zoom: 1 },
  right: { yaw: Math.PI / 2, pitch: 0.05, zoom: 1 },
  top: { yaw: 0, pitch: 1.35, zoom: 1.05 },
  front34: { yaw: 0.72, pitch: 0.22, zoom: 0.98 },
  rear34: { yaw: Math.PI - 0.72, pitch: 0.22, zoom: 0.98 },
  detail: { yaw: 0.5, pitch: 0.14, zoom: 0.52 },
};

/** One turn of the idle rotation takes this long, in seconds. Slow and continuous, as the PRD asks. */
const IDLE_TURN_SECONDS = 26;
const SWITCH_FADE_SECONDS = 0.24;

/** The clock used for the cross-fade; falls back safely if performance is unavailable. */
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export interface CarShowroomOptions {
  /** Low tier: no reflections, no sweep glow, fewer lights. */
  lowDetail?: boolean;
}

export class CarShowroom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  private readonly turntable = new THREE.Group();
  private environment: THREE.WebGLRenderTarget | null = null;
  private model: RealCarModel | null = null;
  private hologram: Hologram | null = null;
  private platform!: THREE.Group;
  private sweep!: THREE.Mesh;
  private currentId: RealCarId | null = null;
  private currentColour = 0;
  private hologramOn = false;
  private yaw = 0.72;
  private pitch = 0.2;
  private distance = 9.5;
  private velocity = 0;
  /** Idle rotation is on until the player drags, then it resumes after a pause. */
  private autoRotate = true;
  private idle = 10;
  /** Set while a named angle is being shown; idle rotation waits. */
  private angle: ShowAngle | null = null;
  /**
   * Cross-fade state when the car changes, timed against the clock rather than against
   * frames: on a slow device the frame time is clamped, and a frame-counted fade took
   * about a second instead of a quarter of one.
   */
  private fadeStartedAt = 0;
  private fading = false;
  private pending: { id: RealCarId; colour: number; hologram: boolean } | null = null;
  /** Framing, as fractions of the viewport, so the UI panels do not cover the car. */
  private focusX = 0.5;
  private focusY = 0.5;
  private room = 1;
  private elapsed = 0;
  private readonly lowDetail: boolean;

  constructor(private readonly renderer: Renderer, options: CarShowroomOptions = {}) {
    this.lowDetail = options.lowDetail ?? false;
    this.buildRoom();
  }

  /** The neutral dark showroom: floor, light platform and lighting that reveals the body. */
  private buildRoom(): void {
    if (!this.lowDetail) {
      const pmrem = new THREE.PMREMGenerator(this.renderer.gl);
      this.environment = pmrem.fromScene(new RoomEnvironment(), 0.03);
      this.scene.environment = this.environment.texture;
      this.scene.environmentIntensity = 0.62;
      pmrem.dispose();
    }

    const [element, context] = canvas(4, 256);
    const gradient = context.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#05070c');
    gradient.addColorStop(0.5, '#111a29');
    gradient.addColorStop(1, '#070a10');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 4, 256);
    this.scene.background = texture(element, false);
    this.scene.fog = new THREE.Fog(0x0a0e16, 18, 42);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(22, 72).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0d1119, metalness: 0.6, roughness: 0.34 }),
    );
    floor.receiveShadow = !this.lowDetail;
    this.scene.add(floor);

    // The circular blue/red light platform the PRD asks the hologram to stand on.
    this.platform = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(3.5, 64).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0b1018, metalness: 0.72, roughness: 0.26 }),
    );
    disc.position.y = 0.004;
    this.platform.add(disc);
    const ring = (inner: number, outer: number, colour: number, opacity: number) => {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, 72).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      mesh.position.y = 0.008;
      return mesh;
    };
    this.platform.add(ring(3.32, 3.5, 0x27a8ff, 0.85));
    this.platform.add(ring(3.06, 3.16, 0xe11d2e, 0.5));
    this.platform.add(ring(2.4, 2.46, 0x4fd8ff, 0.3));
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: radialTexture('rgba(60,150,255,0.3)', 'rgba(60,150,255,0)', 128),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    glow.position.y = 0.006;
    this.platform.add(glow);
    this.scene.add(this.platform);

    // Subtle floor reflection under the car.
    if (!this.lowDetail) {
      const reflection = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          map: radialTexture('rgba(150,180,220,0.22)', 'rgba(150,180,220,0)', 128),
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }),
      );
      reflection.position.y = 0.002;
      this.scene.add(reflection);
    }

    // A vertical light sweep used when the car changes, as the PRD's "subtle light sweep".
    this.sweep = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 3.4),
      new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.sweep.position.set(0, 1.5, 0);
    this.sweep.visible = false;
    this.scene.add(this.sweep);

    // Lighting: a key that reveals the body curves, a cool rim and a soft fill.
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(4.5, 7, 5.5);
    if (!this.lowDetail) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 20;
      key.shadow.camera.left = -6;
      key.shadow.camera.right = 6;
      key.shadow.camera.top = 6;
      key.shadow.camera.bottom = -6;
      key.shadow.bias = -0.0012;
    }
    const rim = new THREE.DirectionalLight(0x8fc6ff, 1.5);
    rim.position.set(-5, 3.4, -5);
    const fill = new THREE.DirectionalLight(0xffd9c0, 0.7);
    fill.position.set(-3, 2, 4.5);
    const ambient = new THREE.HemisphereLight(0x9fbbe0, 0x0a0d14, 0.55);
    this.scene.add(key, rim, fill, ambient, this.turntable);
  }

  /** Shows a car, with a short cross-fade and a light sweep when it replaces another. */
  setCar(id: RealCarId, colour = 0, hologram = false, immediate = false): void {
    if (this.currentId === id && this.currentColour === colour && this.hologramOn === hologram && this.model) return;
    if (!this.model || immediate || this.lowDetail) {
      this.applyCar(id, colour, hologram);
      return;
    }
    // Cross-dissolve: fade out, swap, fade in. A second tap during a fade simply
    // replaces what is pending, so rapid taps always end on the last car asked for.
    this.pending = { id, colour, hologram };
    this.fading = true;
    this.fadeStartedAt = now();
  }

  private applyCar(id: RealCarId, colour: number, hologram: boolean): void {
    if (this.model) {
      this.turntable.remove(this.model.root);
      disposeRealCarModel(this.model);
      this.model = null;
    }
    if (this.hologram) {
      this.turntable.remove(this.hologram.group);
      this.hologram.dispose();
      this.hologram = null;
    }
    const spec = getRealCar(id);
    const model = createRealCarModel(spec, colour);
    model.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.castShadow = !this.lowDetail;
    });
    this.turntable.add(model.root);
    this.model = model;
    this.currentId = id;
    this.currentColour = colour;
    this.hologramOn = hologram;
    this.fading = false;
    if (hologram) this.showHologram(true);
    // Frame the car by its own size, so nothing is ever cropped.
    const span = Math.max(spec.dimensions.length, spec.dimensions.width * 1.6);
    this.distance = span * 1.95 + 2.4;
    this.platform.scale.setScalar(clamp(span / 4.6, 0.8, 1.45));
    this.turntable.position.y = 0;
  }

  /** Turns the hologram of the car on or off. It is the same car, from the same geometry. */
  showHologram(on: boolean): void {
    this.hologramOn = on;
    if (!this.model) return;
    if (on && !this.hologram) {
      this.hologram = createHologram(this.model);
      this.turntable.add(this.hologram.group);
    } else if (!on && this.hologram) {
      this.turntable.remove(this.hologram.group);
      this.hologram.dispose();
      this.hologram = null;
    }
    if (this.model) this.model.body.visible = !on;
    for (const wheel of this.model?.wheels ?? []) wheel.visible = !on;
  }

  get hologramVisible(): boolean {
    return this.hologramOn;
  }

  get carId(): RealCarId | null {
    return this.currentId;
  }

  /** Snaps to one of the required inspection angles, easing into it. */
  setAngle(angle: ShowAngle | null): void {
    this.angle = angle;
    if (!angle) {
      // Back to the slow continuous idle turn. The easing target must be cleared too, or
      // the car is pulled towards the last inspected angle for ever and the turn stalls.
      this.targetYaw = null;
      this.targetPitch = null;
      this.targetZoom = 1;
      this.zoom = Math.min(this.zoom, 1.35);
      this.idle = 1;
      this.autoRotate = true;
      return;
    }
    const view = ANGLE_VIEWS[angle];
    this.targetYaw = view.yaw;
    this.targetPitch = view.pitch;
    this.targetZoom = view.zoom;
    this.autoRotate = false;
    this.velocity = 0;
  }

  private targetYaw: number | null = null;
  private targetPitch: number | null = null;
  private targetZoom = 1;
  private zoom = 1;

  setAutoRotate(on: boolean): void {
    this.autoRotate = on;
    if (on) {
      this.angle = null;
      // Same reason as in setAngle(null): a leftover easing target stops the idle turn.
      this.targetYaw = null;
      this.targetPitch = null;
    }
  }

  get autoRotating(): boolean {
    return this.autoRotate;
  }

  /** The inspection angle currently being shown, or null when the showroom turns freely. */
  get currentAngle(): ShowAngle | null {
    return this.angle;
  }

  /** Where the car sits on screen, as fractions of the viewport. */
  setFraming(x: number, y: number, room = 1): void {
    this.focusX = x;
    this.focusY = y;
    this.room = room;
  }

  rotate(dx: number, dy: number): void {
    this.yaw += dx * 0.008;
    this.velocity = dx * 0.008 * 60;
    this.pitch = clamp(this.pitch + dy * 0.004, 0.03, 1.42);
    this.idle = 0;
    this.autoRotate = false;
    this.angle = null;
    this.targetYaw = null;
    this.targetPitch = null;
  }

  zoomBy(delta: number): void {
    this.zoom = clamp(this.zoom + delta, 0.42, 1.35);
    this.targetZoom = this.zoom;
    this.idle = 0;
  }

  /** Advances the showroom; call once per frame before render(). */
  update(dt: number): void {
    this.elapsed += dt;
    this.idle += dt;
    this.velocity = damp(this.velocity, 0, 3, dt);

    // The car's own slow continuous turn when the showroom is left alone.
    if (this.autoRotate && this.idle > 0.6) this.yaw += (Math.PI * 2 / IDLE_TURN_SECONDS) * dt;
    else if (Math.abs(this.velocity) > 0.0001) this.yaw += this.velocity * dt;

    // Ease towards a requested inspection angle.
    if (this.targetYaw !== null) {
      const diff = Math.atan2(Math.sin(this.targetYaw - this.yaw), Math.cos(this.targetYaw - this.yaw));
      this.yaw += diff * Math.min(1, dt * 7);
      if (Math.abs(diff) < 0.002) this.targetYaw = null;
    }
    if (this.targetPitch !== null) {
      this.pitch += (this.targetPitch - this.pitch) * Math.min(1, dt * 7);
    }
    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 7);

    // Cross-fade between cars, measured against the clock so it always takes the same
    // short time however slowly the device is drawing.
    if (this.fading) {
      const elapsed = (now() - this.fadeStartedAt) / 1000;
      if (elapsed >= SWITCH_FADE_SECONDS * 0.5 && this.pending) {
        const next = this.pending;
        this.pending = null;
        this.applyCar(next.id, next.colour, next.hologram);
        // The subtle light sweep across the car as it arrives.
        this.sweep.visible = !this.lowDetail;
        this.sweep.position.x = -3;
      }
      if (elapsed >= SWITCH_FADE_SECONDS) {
        this.fading = false;
        this.sweep.visible = false;
      }
    }
    if (this.sweep.visible) {
      this.sweep.position.x += dt * 9;
      (this.sweep.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.5 - Math.abs(this.sweep.position.x) * 0.14);
      if (this.sweep.position.x > 3.4) this.sweep.visible = false;
    }

    // The hologram's scanning sweep.
    this.hologram?.update(dt);
    // The platform ring breathes very gently.
    if (this.platform) this.platform.rotation.y = this.elapsed * 0.12;

    this.turntable.rotation.y = this.yaw;

    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.camera.aspect = width / height;
    const fit = Math.max(1, 1.75 / this.camera.aspect);
    // `room` is the share of the viewport width the car may fill, so the side panels never
    // cover it. This is the framing at zoom 1, and it is unchanged.
    const base = Math.max(this.distance, (this.distance * 0.9) / Math.max(0.2, this.room)) * fit;
    // Zoom is applied to that, so pinching, the wheel and the PRD's closer detail view all
    // actually move the camera. It was previously swallowed by a Math.max against `room`,
    // which left every zoom level at exactly the same distance.
    const distance = Math.max(base * this.zoom, this.distance * 0.28);
    const lift = 0.62;
    this.camera.position.set(0, lift + Math.sin(this.pitch) * distance, Math.cos(this.pitch) * distance);
    this.camera.lookAt(0, lift, 0);
    this.camera.setViewOffset(width, height, (0.5 - this.focusX) * width, (0.5 - this.focusY) * height, width, height);
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.gl.toneMappingExposure = 1.06;
    this.renderer.render(this.scene, this.camera);
  }

  /** True once a car is built and drawn. */
  get ready(): boolean {
    return this.model !== null;
  }

  dispose(): void {
    if (this.model) disposeRealCarModel(this.model);
    this.model = null;
    this.hologram?.dispose();
    this.hologram = null;
    disposeTree(this.scene);
    this.environment?.dispose();
    this.environment = null;
  }
}
