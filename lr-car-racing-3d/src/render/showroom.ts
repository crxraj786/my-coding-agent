/** Turntable scene behind the menu and garage. Loads one car at a time. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clamp, damp } from '../core/math';
import { createCar, type CarAppearance, type CarModel } from './carModel';
import { disposeTree, type Renderer } from './renderer';
import { canvas, radialTexture, texture } from './textures';

/** Width in metres that must fit on screen as the car turns. */
const CAR_SPAN = 4.9;
/** The visible side of the car sits this much nearer to the camera than its centre. */
const CAR_HALF_WIDTH = 1;
/** The first-launch intro's camera move. Long enough for the logo reveal to finish inside it. */
const INTRO_SECONDS = 4.4;

export class Showroom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
  private readonly turntable = new THREE.Group();
  private environment!: THREE.WebGLRenderTarget;
  private car: CarModel | null = null;
  private carKey = '';
  private yaw = 0.75;
  private pitch = 0.2;
  private distance = 10.5;
  private velocity = 0;
  private idle = 10;
  private focusX = 0.5;
  private focusY = 0.5;
  private room = 1;
  /** Seconds spent in the intro camera move, or null when there is none. */
  private introTime: number | null = null;
  /** True once a still picture has been drawn, so the menu can skip redrawing it. */
  private stillDrawn = false;

  constructor(private readonly renderer: Renderer) {
    this.restoreReflections();
    this.scene.environmentIntensity = 0.55;

    const [element, context] = canvas(4, 256);
    const gradient = context.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, '#05070c');
    gradient.addColorStop(0.55, '#141c2c');
    gradient.addColorStop(1, '#07090e');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 4, 256);
    this.scene.background = texture(element, false);
    this.scene.fog = new THREE.Fog(0x0b0f18, 16, 34);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 72).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x10141d, metalness: 0.55, roughness: 0.38 }),
    );
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: radialTexture('rgba(90,150,255,0.28)', 'rgba(90,150,255,0)', 128),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    glow.position.y = 0.005;
    const ring = (inner: number, outer: number, color: number) => {
      const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color }));
      mesh.position.y = 0.012;
      return mesh;
    };
    this.scene.add(floor, glow, ring(3.35, 3.42, 0x1f9bff), ring(4.9, 4.93, 0xd61f2c), this.turntable);

    this.scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x101018, 0.7));
    const lamp = (color: number, intensity: number, x: number, y: number, z: number) => {
      const light = new THREE.DirectionalLight(color, intensity);
      light.position.set(x, y, z);
      this.scene.add(light);
    };
    lamp(0xffffff, 1.7, 5, 8, 6);
    lamp(0x3aa0ff, 1.5, -7, 3, -4);
    lamp(0xff3347, 0.8, 7, 2, -6);
  }

  /** Builds the studio reflection map (again after a lost graphics context). */
  restoreReflections(): void {
    this.environment?.dispose();
    const pmrem = new THREE.PMREMGenerator(this.renderer.gl);
    const room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04);
    disposeTree(room);
    pmrem.dispose();
    this.scene.environment = this.environment.texture;
  }

  setCar(look: CarAppearance): void {
    const key = JSON.stringify(look);
    if (key === this.carKey) return;
    this.carKey = key;
    this.releaseCar();
    this.car = createCar(look, { clearcoat: true, shadows: false, headlights: false });
    this.turntable.add(this.car.root);
  }

  private releaseCar(): void {
    if (!this.car) return;
    this.turntable.remove(this.car.root);
    disposeTree(this.car.root);
    this.car = null;
  }

  /** Where the car sits, and how much width it has, as fractions of the viewport. */
  setFraming(x: number, y: number, room = 1): void {
    this.focusX = x;
    this.focusY = y;
    this.room = room;
  }

  /**
   * Starts a slow push-in on the car for the launch intro. Camera and turntable
   * only; the scene, the car and the renderer's own settings are untouched.
   * Returns the function that ends it, which puts the menu framing back.
   */
  beginIntro(): () => void {
    this.introTime = 0;
    this.yaw = 0.42;
    this.pitch = 0.17;
    this.idle = 0;
    this.velocity = 0;
    this.stillDrawn = false;
    return () => {
      this.introTime = null;
      this.pitch = 0.2;
      this.stillDrawn = false;
    };
  }

  /** True when another frame would look exactly like the last one. */
  get settled(): boolean {
    return this.introTime === null && this.idle > 2.5 && Math.abs(this.velocity) < 0.0005 && this.carKey !== '' && this.stillDrawn;
  }

  rotate(dx: number, dy: number): void {
    this.yaw += dx * 0.008;
    this.velocity = dx * 0.008 * 60;
    this.pitch = clamp(this.pitch + dy * 0.004, 0.08, 0.6);
    this.idle = 0;
  }

  zoom(delta: number): void {
    this.distance = clamp(this.distance + delta, 7.8, 14);
    this.idle = 0;
  }

  update(dt: number): void {
    this.idle += dt;
    this.velocity = damp(this.velocity, 0, 3, dt);
    if (this.idle > 0.05) this.yaw += this.velocity * dt;
    if (this.idle > 2.5) this.yaw += 0.22 * dt;
    this.turntable.rotation.y = this.yaw;
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);
    this.camera.aspect = width / height;
    // Keep the whole car visible on narrow screens and between side panels.
    const across = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect * this.room;
    let distance = Math.max(this.distance * Math.max(1, 1.75 / this.camera.aspect), CAR_HALF_WIDTH + CAR_SPAN / across);
    let pitch = this.pitch;
    let lift = 0.6;
    let focusX = this.focusX;
    let focusY = this.focusY;
    if (this.introTime !== null) {
      // Ease-out from wide and high to the menu's own framing, so leaving the intro is seamless.
      this.introTime = Math.min(INTRO_SECONDS, this.introTime + dt);
      const t = this.introTime / INTRO_SECONDS;
      const ease = 1 - (1 - t) ** 3;
      const fit = Math.max(1, 1.75 / this.camera.aspect);
      distance = Math.max((this.distance + (5.2 * (1 - ease))) * fit, CAR_HALF_WIDTH + CAR_SPAN / across);
      pitch = this.pitch + 0.14 * (1 - ease);
      lift = 0.6 - 0.1 * (1 - ease);
      focusX = 0.5 + (this.focusX - 0.5) * ease;
      focusY = 0.5 + (this.focusY - 0.5) * ease;
    }
    this.camera.position.set(0, lift + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
    this.camera.lookAt(0, lift, 0);
    this.camera.setViewOffset(width, height, (0.5 - focusX) * width, (0.5 - focusY) * height, width, height);
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.gl.toneMappingExposure = 1.05;
    this.renderer.render(this.scene, this.camera);
    this.stillDrawn = this.introTime === null && this.idle > 2.5 && Math.abs(this.velocity) < 0.0005;
  }
}
