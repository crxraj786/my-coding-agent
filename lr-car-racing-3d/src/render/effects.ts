/** Pooled particles, skid marks and speed streaks. No per-frame allocations. */
import * as THREE from 'three';

export class Particles {
  readonly points: THREE.Points;
  private readonly position: Float32Array;
  private readonly color: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly velocity: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly spec: Float32Array;
  private next = 0;
  private readonly uniforms = { scale: { value: 400 } };
  private readonly tmp = new THREE.Color();

  constructor(private readonly max: number, additive: boolean) {
    this.position = new Float32Array(max * 3);
    this.color = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.velocity = new Float32Array(max * 3);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max);
    this.spec = new Float32Array(max * 4);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    geometry.setAttribute('tint', new THREE.BufferAttribute(this.color, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    geometry.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `
        attribute vec3 tint; attribute float size; attribute float alpha;
        uniform float scale;
        varying vec3 vTint; varying float vAlpha;
        void main() {
          vTint = tint; vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(size * scale / max(0.1, -mv.z), 256.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vTint; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = vAlpha * smoothstep(0.5, 0.08, d);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vTint, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  clear(): void {
    this.life.fill(0);
    this.alpha.fill(0);
    this.size.fill(0);
    const attributes = this.points.geometry.attributes;
    for (const name of ['size', 'alpha']) attributes[name]!.needsUpdate = true;
  }

  setViewport(heightPx: number, fov: number): void {
    this.uniforms.scale.value = heightPx / (2 * Math.tan((fov * Math.PI) / 360));
  }

  emit(
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size0: number, size1: number, color: number, alpha: number, gravity = 0,
  ): void {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.position.set([x, y, z], i * 3);
    this.velocity.set([vx, vy, vz], i * 3);
    this.tmp.set(color);
    this.color.set([this.tmp.r, this.tmp.g, this.tmp.b], i * 3);
    this.age[i] = 0;
    this.life[i] = life;
    this.spec.set([size0, size1, alpha, gravity], i * 4);
  }

  update(dt: number): void {
    const p = this.position;
    const v = this.velocity;
    for (let i = 0; i < this.max; i++) {
      const life = this.life[i]!;
      if (life <= 0) continue;
      const age = (this.age[i] = this.age[i]! + dt);
      if (age >= life) {
        this.life[i] = 0;
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      const k = i * 3;
      const drag = Math.max(0, 1 - 1.6 * dt);
      v[k] = v[k]! * drag;
      v[k + 1] = v[k + 1]! * drag - this.spec[i * 4 + 3]! * dt;
      v[k + 2] = v[k + 2]! * drag;
      p[k] = p[k]! + v[k]! * dt;
      p[k + 1] = p[k + 1]! + v[k + 1]! * dt;
      p[k + 2] = p[k + 2]! + v[k + 2]! * dt;
      const t = age / life;
      this.size[i] = this.spec[i * 4]! + (this.spec[i * 4 + 1]! - this.spec[i * 4]!) * t;
      this.alpha[i] = this.spec[i * 4 + 2]! * Math.min(1, t * 8) * (1 - t);
    }
    const attributes = this.points.geometry.attributes;
    for (const name of ['position', 'tint', 'size', 'alpha']) attributes[name]!.needsUpdate = true;
  }
}

export class SkidMarks {
  readonly mesh: THREE.Mesh;
  private readonly position: Float32Array;
  private head = 0;
  private used = 0;
  private readonly last = new Map<number, [number, number, number]>();

  constructor(private readonly max = 1400) {
    this.position = new Float32Array(max * 12);
    const index: number[] = [];
    for (let i = 0; i < max; i++) {
      const a = i * 4;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    geometry.setIndex(index);
    geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: 0x06070a, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
    }));
    this.mesh.frustumCulled = false;
  }

  /** Extends the trail for one wheel; `wheel` is any stable key. */
  add(wheel: number, x: number, y: number, z: number, width = 0.26): void {
    const previous = this.last.get(wheel);
    if (!previous) {
      this.last.set(wheel, [x, y, z]);
      return;
    }
    const [px, py, pz] = previous;
    const length = Math.hypot(x - px, z - pz);
    if (length < 0.35) return;
    this.last.set(wheel, [x, y, z]);
    if (length > 4) return;
    const nx = (-(z - pz) / length) * (width / 2);
    const nz = ((x - px) / length) * (width / 2);
    this.position.set([
      px + nx, py + 0.045, pz + nz, px - nx, py + 0.045, pz - nz,
      x + nx, y + 0.045, z + nz, x - nx, y + 0.045, z - nz,
    ], this.head * 12);
    this.head = (this.head + 1) % this.max;
    this.used = Math.min(this.max, this.used + 1);
    this.mesh.geometry.setDrawRange(0, this.used * 6);
    this.mesh.geometry.attributes.position!.needsUpdate = true;
  }

  lift(wheel: number): void {
    this.last.delete(wheel);
  }

  clear(): void {
    this.last.clear();
    this.head = this.used = 0;
    this.mesh.geometry.setDrawRange(0, 0);
  }
}

/** Streaks around the edge of the view at high speed; attach to the camera. */
export class SpeedLines {
  readonly lines: THREE.LineSegments;
  private readonly position: Float32Array;
  private readonly count = 56;
  private readonly material = new THREE.LineBasicMaterial({
    color: 0xcfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  });

  constructor() {
    this.position = new Float32Array(this.count * 6);
    for (let i = 0; i < this.count; i++) this.spawn(i, -4 - Math.random() * 18);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    this.lines = new THREE.LineSegments(geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }

  private spawn(i: number, z: number): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 3.4 + Math.random() * 4.5;
    const x = Math.cos(angle) * radius * 1.5;
    const y = Math.sin(angle) * radius * 0.75;
    this.position.set([x, y, z, x, y, z - 1.6], i * 6);
  }

  update(intensity: number, speed: number, dt: number): void {
    this.material.opacity += (intensity * 0.5 - this.material.opacity) * Math.min(1, dt * 6);
    this.lines.visible = this.material.opacity > 0.01;
    if (!this.lines.visible) return;
    for (let i = 0; i < this.count; i++) {
      const k = i * 6;
      const move = speed * dt * 0.9;
      this.position[k + 2] = this.position[k + 2]! + move;
      this.position[k + 5] = this.position[k + 5]! + move;
      if (this.position[k + 5]! > -2) this.spawn(i, -18 - Math.random() * 8);
    }
    this.lines.geometry.attributes.position!.needsUpdate = true;
  }
}
