import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { QualityProfile } from './quality';

/** Owns the WebGL context, resolution scaling and the optional bloom chain. */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private quality: QualityProfile;
  private scale = 1;
  private frameTime = 1 / 60;
  private sinceAdjust = 0;
  private width = 1;
  private height = 1;
  contextLost = false;
  onLost: () => void = () => {};
  /** Rebuild GPU-only data (reflection maps) once the context is back. */
  onRestore: () => void = () => {};

  constructor(canvas: HTMLCanvasElement, quality: QualityProfile) {
    this.quality = quality;
    // Create the context at the canvas's real size, not the default 300x150.
    canvas.width = Math.floor(window.innerWidth * this.pixelRatio);
    canvas.height = Math.floor(window.innerHeight * this.pixelRatio);
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.onLost();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.onRestore();
    });
    this.setQuality(quality);
  }

  get profile(): QualityProfile {
    return this.quality;
  }

  setQuality(quality: QualityProfile): void {
    this.quality = quality;
    this.scale = 1;
    this.gl.shadowMap.enabled = quality.shadows;
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.resize(window.innerWidth, window.innerHeight);
  }

  private get pixelRatio(): number {
    return Math.max(0.6, Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio) * this.scale);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.gl.setPixelRatio(this.pixelRatio);
    this.gl.setSize(this.width, this.height);
    // setSize leaves three.js's scissor box at the old size, and the Android
    // emulator's WebView clipped drawing to it although scissoring was off.
    this.gl.setScissor(0, 0, this.width, this.height);
    this.composer?.setPixelRatio(this.pixelRatio);
    this.composer?.setSize(this.width, this.height);
  }

  private ensureComposer(scene: THREE.Scene, camera: THREE.Camera): EffectComposer {
    if (!this.composer) {
      const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
      this.composer = new EffectComposer(this.gl, target);
      this.renderPass = new RenderPass(scene, camera);
      this.composer.addPass(this.renderPass);
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(this.width, this.height), 0.42, 0.5, 0.92));
      this.composer.addPass(new OutputPass());
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(this.width, this.height);
    }
    this.renderPass!.scene = scene;
    this.renderPass!.camera = camera;
    return this.composer;
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.contextLost) return;
    if (this.quality.bloom) this.ensureComposer(scene, camera).render();
    else this.gl.render(scene, camera);
  }

  /** Lowers or restores the render resolution to hold a steady frame rate. */
  adapt(dt: number): void {
    this.frameTime += (Math.min(dt, 0.2) - this.frameTime) * 0.05;
    this.sinceAdjust += dt;
    if (this.sinceAdjust < 2) return;
    const before = this.scale;
    if (this.frameTime > 1 / 40) this.scale = Math.max(0.55, this.scale - 0.15);
    else if (this.frameTime < 1 / 56) this.scale = Math.min(1, this.scale + 0.1);
    if (before !== this.scale) {
      this.sinceAdjust = 0;
      this.resize(this.width, this.height);
    }
  }

  get fps(): number {
    return 1 / this.frameTime;
  }
}

/** Frees GPU memory held by everything under `root`. */
export function disposeTree(root: THREE.Object3D): void {
  const materials = new Set<THREE.Material>();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    mesh.geometry?.dispose();
    if (mesh.material) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(m);
    if ((node as THREE.InstancedMesh).isInstancedMesh) (node as THREE.InstancedMesh).dispose();
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
    material.dispose();
  }
}
