/** Sky, lighting, terrain and themed scenery. Everything is generated, nothing is downloaded. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createRng, lerp, smoothstep } from '../core/math';
import type { Track } from '../track/track';
import type { QualityProfile } from './quality';
import { RoadIndex, computeHeightField, heightAt, trackBounds, wave, type Bounds, type HeightField } from './terrain';
import { bannerTexture, canvas, facadeTextures, noiseTexture, texture } from './textures';
import { mixedBiome, type Biome } from './biomes';
import { THEMES, type ThemeStyle } from './themes';

export interface Environment {
  group: THREE.Group;
  style: ThemeStyle;
  sun: THREE.DirectionalLight;
  update(camera: THREE.Camera, focus: THREE.Vector3, time: number, dt: number): void;
}

interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
}

type Rng = () => number;

interface Terrain {
  mesh: THREE.Mesh;
  heightAt(x: number, z: number): number;
}

function buildTerrain(track: Track, field: HeightField, style: ThemeStyle): Terrain {
  const { nx, nz, x0, z0, cell, heights } = field;
  const position = new Float32Array(nx * nz * 3);
  const color = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  const base = new THREE.Color(style.ground.base);
  const alternate = new THREE.Color(style.ground.alternate);
  const rock = new THREE.Color(0x6e727c);
  const tmp = new THREE.Color();
  const bounds = trackBounds(track);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const i = iz * nx + ix;
      const x = x0 + ix * cell;
      const z = z0 + iz * cell;
      position.set([x, heights[i]!, z], i * 3);
      uv.set([x / 14, z / 14], i * 2);
      tmp.copy(base).lerp(alternate, smoothstep(-0.5, 0.5, wave(z * 2.3, x * 2.1)));
      if (track.config.theme === 'alpine') {
        const steep = Math.abs(heights[i]! - heights[iz * nx + Math.max(0, ix - 1)]!) / cell;
        tmp.lerp(rock, smoothstep(0.2, 0.55, steep));
      }
      if (track.config.theme === 'coastal' && heights[i]! < 0.2) tmp.set(0xc9b27c);
      if (track.config.theme === 'mixed') {
        const biome: Biome = mixedBiome(bounds, x, z);
        if (biome === 'desert') tmp.set(0xd2a866).lerp(base, 0.3);
        else if (biome === 'forest') tmp.set(0x3f5a2e).lerp(alternate, smoothstep(-0.5, 0.5, wave(z * 1.7, x * 1.3)) * 0.4);
        else if (biome === 'plain') tmp.set(0x7d8f48).lerp(alternate, smoothstep(-0.5, 0.5, wave(z * 2.1, x * 1.9)) * 0.5);
        else {
          const steep = Math.abs(heights[i]! - heights[iz * nx + Math.max(0, ix - 1)]!) / cell;
          tmp.set(0x6b6f7a).lerp(rock, 0.3 + smoothstep(0.15, 0.5, steep) * 0.7);
        }
      }
      color.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
  }
  const index: number[] = [];
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.98,
    map: noiseTexture('#e6e6e6', ['#ffffff', '#c8c8c8', '#d6d6d6'], 3.4, 11),
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;

  return { mesh, heightAt: (x, z) => heightAt(field, x, z) };
}

function paint(geometry: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const count = flat.getAttribute('position').count;
  const color = new THREE.Color(hex);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) data.set([color.r, color.g, color.b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(data, 3));
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  return flat;
}

const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts)!;

function palmGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.17, 0.3, 7.2, 6, 5);
  trunk.translate(0, 3.6, 0);
  const p = trunk.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + (p.getY(i) / 7.2) ** 2 * 0.9);
  const parts = [paint(trunk, 0x7a5a38)];
  for (let k = 0; k < 7; k++) {
    const frond = new THREE.ConeGeometry(0.55, 3.6, 4, 3);
    frond.scale(1, 1, 0.16);
    frond.translate(0, 1.8, 0);
    const f = frond.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < f.count; i++) f.setZ(i, f.getZ(i) - (f.getY(i) / 3.6) ** 2 * 1.3);
    frond.rotateX(-1.25);
    frond.rotateY((k / 7) * Math.PI * 2);
    frond.translate(0.9, 7.15, 0);
    parts.push(paint(frond, k % 2 ? 0x2f7d3a : 0x3f9446));
  }
  parts.push(paint(new THREE.SphereGeometry(0.38, 6, 5).translate(0.9, 7.1, 0), 0x6a4a28));
  return merge(parts);
}

function pineGeometry(): THREE.BufferGeometry {
  const parts = [paint(new THREE.CylinderGeometry(0.2, 0.28, 1.6, 6).translate(0, 0.8, 0), 0x5b4330)];
  const tiers: Array<[number, number, number, number]> = [
    [2.1, 3, 2.3, 0x1f4a34], [1.65, 2.6, 3.8, 0x24553a], [1.15, 2.2, 5.2, 0x2a6042], [0.55, 1.1, 6.4, 0xe8eef6],
  ];
  for (const [r, h, y, c] of tiers) parts.push(paint(new THREE.ConeGeometry(r, h, 8).translate(0, y, 0), c));
  return merge(parts);
}

function cactusGeometry(): THREE.BufferGeometry {
  const green = 0x3f7a48;
  const stem = (r: number, h: number, x: number, y: number) => paint(new THREE.CylinderGeometry(r, r, h, 8).translate(x, y, 0), green);
  const cap = (r: number, x: number, y: number) => paint(new THREE.SphereGeometry(r, 8, 6).translate(x, y, 0), green);
  return merge([
    stem(0.42, 4.6, 0, 2.3), cap(0.42, 0, 4.6),
    paint(new THREE.CylinderGeometry(0.24, 0.24, 1.1, 7).rotateZ(Math.PI / 2).translate(0.75, 2.2, 0), green),
    stem(0.26, 1.7, 1.25, 3), cap(0.26, 1.25, 3.85),
    paint(new THREE.CylinderGeometry(0.22, 0.22, 0.9, 7).rotateZ(Math.PI / 2).translate(-0.65, 2.9, 0), green),
    stem(0.23, 1.1, -1.05, 3.4), cap(0.23, -1.05, 3.95),
  ]);
}

function rockGeometry(hex: number, seed: number): THREE.BufferGeometry {
  const rng = createRng(seed);
  const rock = new THREE.DodecahedronGeometry(1, 0).toNonIndexed();
  const p = rock.getAttribute('position') as THREE.BufferAttribute;
  // Shared corners must move together or the rock would split open.
  const moved = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    const k = moved.get(key) ?? moved.set(key, 0.7 + rng() * 0.6).get(key)!;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k);
  }
  return paint(rock, hex);
}

function mesaGeometry(seed: number): THREE.BufferGeometry {
  const rng = createRng(seed);
  const radii = Array.from({ length: 10 }, () => 0.75 + rng() * 0.5);
  const parts: THREE.BufferGeometry[] = [];
  const layers: Array<[number, number, number, number]> = [
    [1.25, 1.05, 0.45, 0xb0673c], [1.02, 0.95, 0.3, 0xc07848], [0.9, 0.82, 0.25, 0xa85f38],
  ];
  let y = 0;
  for (const [bottom, top, h, color] of layers) {
    const layer = new THREE.CylinderGeometry(top, bottom, h, 10);
    const p = layer.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const angle = Math.atan2(p.getZ(i), p.getX(i));
      const k = radii[((Math.round((angle / (Math.PI * 2)) * 10) % 10) + 10) % 10]!;
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    layer.translate(0, y + h / 2, 0);
    y += h;
    parts.push(paint(layer, color));
  }
  return merge(parts);
}

function cabinGeometry(): THREE.BufferGeometry {
  return merge([
    paint(new THREE.BoxGeometry(7, 3.2, 5).translate(0, 1.6, 0), 0x6a4a35),
    paint(new THREE.ConeGeometry(5.2, 2.6, 4).rotateY(Math.PI / 4).scale(1, 1, 0.75).translate(0, 4.5, 0), 0xe9eef6),
    paint(new THREE.BoxGeometry(1.1, 2, 0.15).translate(-1.4, 1, 2.52), 0x2c1d12),
  ]);
}

function warmWindows(): THREE.BufferGeometry {
  return merge([
    new THREE.PlaneGeometry(1.3, 1).translate(1, 1.9, 2.53),
    new THREE.PlaneGeometry(1.3, 1).translate(2.8, 1.9, 2.53),
  ]);
}

/** A facade box whose window size stays constant whatever the building size. */
function buildingGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(w, h, d);
  box.translate(0, h / 2, 0);
  const uv = box.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry faces: +x, -x, +y, -y, +z, -z with four vertices each.
  for (let face = 0; face < 6; face++) {
    const across = face < 2 ? d : w;
    for (let v = 0; v < 4; v++) {
      const i = face * 4 + v;
      if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01);
      else uv.setXY(i, uv.getX(i) * (across / 17), uv.getY(i) * (h / 32));
    }
  }
  return box;
}

/** Splits instances into angular sectors so whole sectors can be frustum culled. */
function instanced(
  group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, items: Placement[], bounds: Bounds, shadow = false,
): void {
  const sectors: Placement[][] = Array.from({ length: 6 }, () => []);
  for (const item of items) {
    const a = Math.atan2(item.z - bounds.cz, item.x - bounds.cx) + Math.PI;
    sectors[Math.min(5, Math.floor((a / (Math.PI * 2)) * 6))]!.push(item);
  }
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const sector of sectors) {
    if (!sector.length) continue;
    const mesh = new THREE.InstancedMesh(geometry, material, sector.length);
    sector.forEach((p, i) => {
      quaternion.setFromAxisAngle(up, p.yaw);
      matrix.compose(new THREE.Vector3(p.x, p.y, p.z), quaternion, new THREE.Vector3(p.sx, p.sy, p.sz));
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = shadow;
    group.add(mesh);
  }
}

interface Builder {
  group: THREE.Group;
  track: Track;
  bounds: Bounds;
  roads: RoadIndex;
  terrain: Terrain;
  rng: Rng;
  density: number;
}

/** Random ground positions between `min` and `max` metres beyond the barrier. */
function scatter(
  b: Builder, count: number, min: number, max: number, scale: [number, number],
  accept: (x: number, z: number, y: number) => boolean = () => true,
): Placement[] {
  const out: Placement[] = [];
  const wall = b.track.halfWidth + b.track.config.runoff;
  const pad = 150;
  const wanted = Math.round(count * b.density);
  for (let tries = 0; out.length < wanted && tries < wanted * 30; tries++) {
    const x = lerp(b.bounds.minX - pad, b.bounds.maxX + pad, b.rng());
    const z = lerp(b.bounds.minZ - pad, b.bounds.maxZ + pad, b.rng());
    const distance = b.roads.distance(x, z);
    if (distance < wall + min || distance > wall + max) continue;
    const y = b.terrain.heightAt(x, z);
    if (!accept(x, z, y)) continue;
    const s = lerp(scale[0], scale[1], b.rng());
    out.push({ x, y: y - 0.15, z, yaw: b.rng() * Math.PI * 2, sx: s, sy: s * (0.85 + b.rng() * 0.3), sz: s });
  }
  return out;
}

/** Evenly spaced positions just outside the barrier. */
function alongTrack(b: Builder, spacing: number, offset: number, sides: Array<-1 | 1>): Array<Placement & { side: number }> {
  const out: Array<Placement & { side: number }> = [];
  const step = Math.max(1, Math.round(spacing / b.track.spacing));
  const tunnel = b.track.config.tunnel;
  for (let i = 0; i < b.track.count; i += step) {
    const f = i / b.track.count;
    if (tunnel && f > tunnel[0] - 0.01 && f < tunnel[1] + 0.01) continue;
    for (const side of sides) {
      const wall = side > 0 ? b.track.wallRight[i]! : b.track.wallLeft[i]!;
      const d = side * (wall + offset);
      const x = b.track.px[i]! + b.track.rx[i]! * d;
      const z = b.track.pz[i]! + b.track.rz[i]! * d;
      // Skip spots that would land on a neighbouring part of the circuit.
      if (b.roads.distance(x, z) < wall + offset - 1.5) continue;
      out.push({ x, y: b.track.py[i]!, z, yaw: Math.atan2(b.track.tx[i]!, b.track.tz[i]!), sx: 1, sy: 1, sz: 1, side });
    }
  }
  return out;
}

const vertexMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });

function streetLamps(b: Builder, spacing: number, glow: number): void {
  const metal = new THREE.MeshStandardMaterial({ color: 0x2f353f, metalness: 0.7, roughness: 0.4 });
  const posts = alongTrack(b, spacing, 1.3, [-1, 1]);
  const pole = merge([
    new THREE.CylinderGeometry(0.09, 0.14, 7, 6).translate(0, 3.5, 0),
    new THREE.BoxGeometry(1.5, 0.1, 0.16).translate(0.7, 7, 0),
  ]);
  const head = new THREE.BoxGeometry(0.6, 0.12, 0.34).translate(1.25, 6.9, 0);
  // Point the arm over the road: local +X must face the centre line.
  const items = posts.map((p) => ({ ...p, yaw: p.yaw + (p.side > 0 ? 0 : Math.PI) }));
  instanced(b.group, pole, metal, items, b.bounds);
  instanced(b.group, head, new THREE.MeshBasicMaterial({ color: glow, toneMapped: false }), items, b.bounds);
}

function billboards(b: Builder, names: Array<[string, string, string]>): void {
  const posts = alongTrack(b, b.track.length / names.length, 4.5, [1]);
  posts.slice(0, names.length).forEach((p, i) => {
    const [title, subtitle, color] = names[i]!;
    const sign = new THREE.Group();
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(9.6, 1.8),
      new THREE.MeshBasicMaterial({ map: bannerTexture(title, subtitle, color), side: THREE.DoubleSide }),
    );
    face.position.y = 3.6;
    sign.add(face);
    const metal = new THREE.MeshStandardMaterial({ color: 0x30363f, metalness: 0.6, roughness: 0.5 });
    for (const x of [-3.8, 3.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.8, 0.25), metal);
      leg.position.set(x, 1.4, 0);
      sign.add(leg);
    }
    sign.position.set(p.x, p.y - 0.3, p.z);
    // Turned partly toward approaching drivers.
    sign.rotation.y = p.yaw + Math.PI * 0.75;
    b.group.add(sign);
  });
}

function grandstand(b: Builder): void {
  const track = b.track;
  const [el, ctx] = canvas(256, 64);
  ctx.fillStyle = '#262c38';
  ctx.fillRect(0, 0, 256, 64);
  const crowd = createRng(77);
  const shirts = ['#e0222f', '#38b6ff', '#f2f4f7', '#f2a900', '#49c46b', '#8b5cf6'];
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = shirts[Math.floor(crowd() * shirts.length)]!;
    ctx.fillRect(crowd() * 254, 8 + crowd() * 50, 3, 5);
  }
  const seats = new THREE.MeshStandardMaterial({ map: texture(el), roughness: 0.9 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x7b828e, roughness: 0.9 });
  const i = track.indexAt(track.length - 30);
  for (const side of [-1, 1]) {
    const wall = side > 0 ? track.wallRight[i]! : track.wallLeft[i]!;
    const d = side * (wall + 6.5);
    const x = track.px[i]! + track.rx[i]! * d;
    const z = track.pz[i]! + track.rz[i]! * d;
    if (b.roads.distance(x, z) < wall + 4) continue;
    const stand = new THREE.Group();
    for (let row = 0; row < 4; row++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2, 1.1 * (row + 1), 34), [concrete, concrete, seats, concrete, concrete, concrete]);
      step.position.set(3 - row * 1.9, 0.55 * (row + 1), 0);
      stand.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.25, 36), concrete);
    roof.position.set(0, 7.6, 0);
    stand.add(roof);
    for (const zz of [-16, 0, 16]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7.6, 0.3), concrete);
      pillar.position.set(-3.9, 3.8, zz);
      stand.add(pillar);
    }
    stand.position.set(x, track.py[i]! - 0.2, z);
    // Local +X faces the road so the tallest row is at the back.
    stand.rotation.y = Math.atan2(-track.rx[i]! * side, -track.rz[i]! * side) - Math.PI / 2;
    b.group.add(stand);
  }
}

function cityScenery(b: Builder): void {
  const facades = [facadeTextures(21), facadeTextures(58)];
  const sizes: Array<[number, number, number]> = [[18, 30, 16], [14, 46, 14], [24, 20, 18], [16, 70, 16], [22, 36, 12]];
  sizes.forEach(([w, h, d], k) => {
    const facade = facades[k % 2]!;
    const material = new THREE.MeshStandardMaterial({
      map: facade.map, emissiveMap: facade.emissive, emissive: 0xffffff, emissiveIntensity: 0.95, roughness: 0.7, metalness: 0.2,
    });
    const items = scatter(b, 46, 14, 150, [0.85, 1.2], (x, z) => b.roads.distance(x, z) > b.track.halfWidth + 24);
    instanced(b.group, buildingGeometry(w, h, d), material, items.map((p) => ({ ...p, yaw: Math.round(p.yaw / (Math.PI / 2)) * (Math.PI / 2) })), b.bounds);
  });
  streetLamps(b, 34, 0xffe2b0);
  grandstand(b);
  billboards(b, [
    ['NEON HARBOR', 'CITY CIRCUIT', '#38b6ff'], ['NOVA FUEL', 'BURN BRIGHTER', '#ff3b4d'],
    ['VELOCIA', 'TYRE WORKS', '#f2a900'], ['LR MOTORSPORT', 'BUILT TO RACE', '#e0222f'],
  ]);
}

function bushGeometry(): THREE.BufferGeometry {
  return merge([
    paint(new THREE.IcosahedronGeometry(0.8, 0).translate(0, 0.45, 0), 0x4f7a34),
    paint(new THREE.IcosahedronGeometry(0.55, 0).translate(0.7, 0.3, 0.2), 0x66913c),
    paint(new THREE.IcosahedronGeometry(0.45, 0).translate(-0.6, 0.25, -0.2), 0x44682e),
  ]);
}

function coastalScenery(b: Builder): void {
  const dry = (_x: number, _z: number, y: number) => y > 0.3;
  const avenue = alongTrack(b, 19, 3.2, [-1, 1]).map((p) => {
    const s = 0.85 + b.rng() * 0.35;
    return { ...p, y: b.terrain.heightAt(p.x, p.z) - 0.2, yaw: b.rng() * Math.PI * 2, sx: s, sy: s, sz: s };
  }).filter((p) => p.y > 0.1);
  instanced(b.group, palmGeometry(), vertexMaterial(), avenue, b.bounds, true);
  instanced(b.group, bushGeometry(), vertexMaterial(), scatter(b, 320, 1, 40, [0.7, 1.7], dry), b.bounds);
  instanced(b.group, palmGeometry(), vertexMaterial(), scatter(b, 170, 2.5, 45, [0.8, 1.25], dry), b.bounds, true);
  instanced(b.group, rockGeometry(0x8a7a68, 3), vertexMaterial(), scatter(b, 160, 3, 110, [0.7, 3.4]), b.bounds);
  const villa = merge([
    paint(new THREE.BoxGeometry(9, 4.2, 7).translate(0, 2.1, 0), 0xf3ead8),
    paint(new THREE.ConeGeometry(7, 2.6, 4).rotateY(Math.PI / 4).scale(1, 1, 0.8).translate(0, 5.5, 0), 0xb8502f),
  ]);
  instanced(b.group, villa, vertexMaterial(), scatter(b, 22, 22, 130, [0.8, 1.2], dry), b.bounds);

  const sea = new THREE.MeshStandardMaterial({
    color: 0x1f6f8b, metalness: 0.55, roughness: 0.18, map: noiseTexture('#cfe8ee', ['#ffffff', '#9fc8d4'], 5, 13),
  });
  sea.map!.repeat.set(70, 70);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 3200).rotateX(-Math.PI / 2), sea);
  water.position.set(b.bounds.minX - 45 - 1200, -0.9, b.bounds.cz);
  water.name = 'water';
  b.group.add(water);

  const tower = merge([
    paint(new THREE.CylinderGeometry(2, 3, 7, 12).translate(0, 3.5, 0), 0xf2f2ee),
    paint(new THREE.CylinderGeometry(1.7, 2, 6, 12).translate(0, 10, 0), 0xc4121f),
    paint(new THREE.CylinderGeometry(1.4, 1.7, 5, 12).translate(0, 15.5, 0), 0xf2f2ee),
    paint(new THREE.ConeGeometry(1.8, 2, 12).translate(0, 21, 0), 0x2b2f36),
  ]);
  const lighthouse = new THREE.Mesh(tower, vertexMaterial());
  lighthouse.position.set(b.bounds.minX - 38, -0.5, b.bounds.cz + 140);
  b.group.add(lighthouse);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2, 12), new THREE.MeshBasicMaterial({ color: 0xfff2b0, toneMapped: false }));
  lamp.position.set(lighthouse.position.x, 18.5, lighthouse.position.z);
  b.group.add(lamp);
  grandstand(b);
  billboards(b, [['SUNSET COAST', 'SEA ROAD', '#ff7a3d'], ['DRIFT CO', 'SIDEWAYS SUPPLY', '#38b6ff'], ['LR MOTORSPORT', 'BUILT TO RACE', '#e0222f']]);
}

function desertScenery(b: Builder): void {
  instanced(b.group, cactusGeometry(), vertexMaterial(), scatter(b, 150, 3, 90, [0.7, 1.3]), b.bounds, true);
  instanced(b.group, rockGeometry(0xa9764a, 5), vertexMaterial(), scatter(b, 260, 2, 130, [0.5, 2.6]), b.bounds);
  instanced(b.group, mesaGeometry(8), vertexMaterial(), scatter(b, 16, 90, 240, [16, 34]), b.bounds);
  instanced(b.group, mesaGeometry(19), vertexMaterial(), scatter(b, 14, 70, 220, [10, 26]), b.bounds);
  grandstand(b);
  billboards(b, [['MIRAGE DUNES', 'DESERT ROUTE', '#ffb020'], ['NOVA FUEL', 'BURN BRIGHTER', '#ff3b4d'], ['VELOCIA', 'TYRE WORKS', '#f2a900']]);
}

function alpineScenery(b: Builder): void {
  instanced(b.group, pineGeometry(), vertexMaterial(), scatter(b, 620, 2.5, 120, [0.8, 1.6]), b.bounds, true);
  instanced(b.group, rockGeometry(0x6c717c, 7), vertexMaterial(), scatter(b, 150, 2, 90, [0.8, 3]), b.bounds);
  const cabins = scatter(b, 14, 8, 60, [0.85, 1.15]);
  instanced(b.group, cabinGeometry(), vertexMaterial(), cabins, b.bounds);
  instanced(b.group, warmWindows(), new THREE.MeshBasicMaterial({ color: 0xffc86b, toneMapped: false }), cabins, b.bounds);
  const poles = alongTrack(b, 16, 0.9, [-1, 1]);
  instanced(b.group, merge([
    paint(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 5).translate(0, 1.6, 0), 0x2b2f36),
    paint(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 5).translate(0, 2.5, 0), 0xff6a1f),
  ]), vertexMaterial(), poles, b.bounds);
  grandstand(b);
  billboards(b, [['FROST PASS', 'MOUNTAIN RUN', '#7fd4ff'], ['LR MOTORSPORT', 'BUILT TO RACE', '#e0222f']]);
}

/** One lap through all the biomes: each zone gets its own scatter rules. */
function mixedScenery(b: Builder): void {
  const biome = (x: number, z: number): Biome => mixedBiome(b.bounds, x, z);
  instanced(b.group, pineGeometry(), vertexMaterial(), scatter(b, 520, 2.5, 140, [0.9, 1.7], (x, z) => biome(x, z) === 'forest'), b.bounds, true);
  instanced(b.group, pineGeometry(), vertexMaterial(), scatter(b, 150, 2.5, 110, [0.8, 1.4], (x, z) => biome(x, z) === 'plain'), b.bounds, true);
  instanced(b.group, pineGeometry(), vertexMaterial(), scatter(b, 160, 2.5, 110, [0.8, 1.4], (x, z) => biome(x, z) === 'mountain'), b.bounds, true);
  instanced(b.group, rockGeometry(0x6c717c, 7), vertexMaterial(), scatter(b, 170, 2, 100, [0.8, 3], (x, z) => biome(x, z) === 'mountain'), b.bounds);
  instanced(b.group, cactusGeometry(), vertexMaterial(), scatter(b, 110, 3, 90, [0.7, 1.3], (x, z) => biome(x, z) === 'desert'), b.bounds, true);
  instanced(b.group, rockGeometry(0xa9764a, 5), vertexMaterial(), scatter(b, 200, 2, 120, [0.5, 2.4], (x, z) => biome(x, z) === 'desert'), b.bounds);
  instanced(b.group, mesaGeometry(8), vertexMaterial(), scatter(b, 10, 90, 220, [14, 30], (x, z) => biome(x, z) === 'desert'), b.bounds);
  const cabins = scatter(b, 8, 8, 60, [0.85, 1.15], (x, z) => biome(x, z) === 'forest');
  instanced(b.group, cabinGeometry(), vertexMaterial(), cabins, b.bounds);
  instanced(b.group, warmWindows(), new THREE.MeshBasicMaterial({ color: 0xffc86b, toneMapped: false }), cabins, b.bounds);
  grandstand(b);
  billboards(b, [
    ['FRONTIER LOOP', 'DESERT • MOUNTAIN • FOREST', '#ffb020'], ['LR MOTORSPORT', 'BUILT TO RACE', '#e0222f'],
  ]);
}

/** A flat airfield: runway lights along the track, hangars, a control tower and floodlights. */
function airportScenery(b: Builder): void {
  const lights = alongTrack(b, 18, 2.2, [-1, 1]);
  instanced(b.group, merge([
    paint(new THREE.CylinderGeometry(0.12, 0.12, 0.4, 5).translate(0, 0.2, 0), 0x3a3f47),
    paint(new THREE.BoxGeometry(0.35, 0.18, 0.35).translate(0, 0.45, 0), 0xf4f8ff),
  ]), new THREE.MeshBasicMaterial({ color: 0xbfe9ff, toneMapped: false }), lights, b.bounds);
  const poles = alongTrack(b, 140, 18, [-1, 1]);
  instanced(b.group, merge([
    paint(new THREE.CylinderGeometry(0.18, 0.25, 22, 6).translate(0, 11, 0), 0x6b707a),
    paint(new THREE.BoxGeometry(3.6, 1.2, 3.6).translate(0, 22.4, 0), 0x2a2e36),
  ]), vertexMaterial(), poles, b.bounds, true);
  const hangarSpots: Placement[] = [];
  for (let k = 0; k < 6; k++) {
    for (const side of [-1, 1]) {
      const x = -640 + k * 230;
      const z = side * 430;
      hangarSpots.push({ x, y: b.terrain.heightAt(x, z), z, yaw: side > 0 ? Math.PI : 0, sx: 1, sy: 1, sz: 1 });
    }
  }
  const hangarColours = [0xc9ced6, 0xb8c2cc, 0xd8dde4];
  instanced(b.group, buildingGeometry(64, 18, 46), vertexMaterial(), hangarSpots.filter((_, i) => i % 3 === 0), b.bounds, true);
  instanced(b.group, buildingGeometry(52, 14, 38), new THREE.MeshStandardMaterial({ color: hangarColours[1], roughness: 0.6, metalness: 0.25 }),
    hangarSpots.filter((_, i) => i % 3 === 1), b.bounds, true);
  instanced(b.group, buildingGeometry(40, 10, 30), new THREE.MeshStandardMaterial({ color: hangarColours[2], roughness: 0.7, metalness: 0.15 }),
    hangarSpots.filter((_, i) => i % 3 === 2), b.bounds, true);
  const towerY = b.terrain.heightAt(1080, -300);
  const tower = merge([
    paint(new THREE.CylinderGeometry(7, 9, 46, 10).translate(0, 23, 0), 0xdfe4ea),
    paint(new THREE.CylinderGeometry(14, 10, 6, 12).translate(0, 49, 0), 0x3b4450),
    paint(new THREE.CylinderGeometry(15, 15, 1.2, 12).translate(0, 53, 0), 0xe0222f),
  ]);
  instanced(b.group, tower, vertexMaterial(), [{ x: 1080, y: towerY - 0.2, z: -300, yaw: 0, sx: 1, sy: 1, sz: 1 }], b.bounds, true);
  grandstand(b);
  billboards(b, [['RUNWAY CIRCUIT', 'AIRPORT • LIVE', '#38b6ff'], ['LR MOTORSPORT', 'BUILT TO RACE', '#e0222f']]);
}

/** Hazy silhouettes far beyond the circuit: peaks, mesas or a city skyline. */
function horizonRing(b: Builder, style: ThemeStyle): void {
  const theme = b.track.config.theme;
  const radius = Math.max(b.bounds.maxX - b.bounds.minX, b.bounds.maxZ - b.bounds.minZ) / 2 + 520;
  const rng = createRng(31);
  const haze = new THREE.Color(style.fog.color);
  const body = new THREE.Color(style.ground.far);
  const snow = new THREE.Color(0xf2f6fc);
  const position: number[] = [];
  const color: number[] = [];
  const push = (a: number, r: number, y: number, c: THREE.Color) => {
    position.push(b.bounds.cx + Math.cos(a) * r, y, b.bounds.cz + Math.sin(a) * r);
    color.push(c.r, c.g, c.b);
  };
  const tint = (mix: number, c = body) => c.clone().lerp(haze, mix);
  const count = theme === 'city' ? 130 : 70;
  for (let layer = 0; layer < 2; layer++) {
    const r = radius + layer * 210;
    const mix = 0.45 + layer * 0.28;
    for (let i = 0; i < count; i++) {
      const a = ((i + rng() * 0.5) / count) * Math.PI * 2;
      const w = (Math.PI * 2) / count;
      // The sea horizon stays open to the west.
      if (theme === 'coastal' && Math.cos(a) < -0.25) continue;
      if (theme === 'city') {
        const h = 30 + rng() * 90 * (layer + 1);
        const c = tint(mix);
        const a2 = a + w * (0.45 + rng() * 0.4);
        push(a, r, -10, c); push(a2, r, -10, c); push(a, r, h, c);
        push(a2, r, -10, c); push(a2, r, h, c); push(a, r, h, c);
      } else {
        const tall = theme === 'alpine' ? 190 : theme === 'mixed' ? 120 : theme === 'airport' ? 30 : theme === 'desert' ? 60 : 75;
        const h = tall * (0.35 + rng() * 0.65) * (layer ? 1.35 : 1);
        const base = tint(mix);
        const peak = theme === 'alpine' ? tint(mix * 0.6, snow) : tint(mix + 0.1);
        const spread = w * (theme === 'desert' ? 1.1 : 1.5);
        if (theme === 'desert') {
          push(a - spread, r, -10, base); push(a + spread, r, -10, base); push(a + spread * 0.55, r, h, peak);
          push(a - spread, r, -10, base); push(a + spread * 0.55, r, h, peak); push(a - spread * 0.55, r, h, peak);
        } else {
          push(a - spread, r, -10, base); push(a + spread, r, -10, base); push(a, r, h, peak);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  ring.renderOrder = -1;
  b.group.add(ring);
}

export function createSky(style: ThemeStyle): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(style.sky.top) },
      horizon: { value: new THREE.Color(style.sky.horizon) },
      below: { value: new THREE.Color(style.sky.below) },
      sunColor: { value: new THREE.Color(style.sky.sun) },
      glow: { value: new THREE.Color(style.sky.glow) },
      sunDir: { value: new THREE.Vector3(...style.sunDirection).normalize() },
      stars: { value: style.sky.stars },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top, horizon, below, sunColor, glow, sunDir;
      uniform float stars;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = d.y > 0.0
          ? mix(horizon, top, pow(clamp(d.y * 1.6, 0.0, 1.0), 0.65))
          : mix(horizon, below, clamp(-d.y * 5.0, 0.0, 1.0));
        float s = max(dot(d, sunDir), 0.0);
        col += glow * (pow(s, 7.0) * 0.4 + pow(s, 90.0) * 0.5) + sunColor * smoothstep(0.9992, 0.9996, s) * 1.5;
        vec3 cell = floor(d * 190.0);
        float r = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        col += vec3(step(0.9972, r)) * stars * smoothstep(0.12, 0.45, d.y);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), material);
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  return sky;
}

/** A small studio-like scene rendered into an environment map for paint reflections. */
export function createReflectionMap(gl: THREE.WebGLRenderer, style: ThemeStyle): THREE.WebGLRenderTarget {
  const scene = new THREE.Scene();
  const sky = createSky(style);
  sky.scale.setScalar(0.02);
  scene.add(sky);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(30, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(style.ground.base).multiplyScalar(0.7) }),
  );
  floor.position.y = -2;
  scene.add(floor);
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(2.6), side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(7, 0.7), strip);
    const a = (i / 6) * Math.PI * 2;
    panel.position.set(Math.cos(a) * 14, 6 + (i % 2) * 2.5, Math.sin(a) * 14);
    panel.lookAt(0, 0, 0);
    scene.add(panel);
  }
  const generator = new THREE.PMREMGenerator(gl);
  const target = generator.fromScene(scene, 0.03);
  generator.dispose();
  scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE.Material | undefined)?.dispose();
  });
  return target;
}

export function buildEnvironment(track: Track, quality: QualityProfile): Environment {
  const style = THEMES[track.config.theme];
  const group = new THREE.Group();
  const bounds = trackBounds(track);
  const roads = new RoadIndex(track);
  const terrain = buildTerrain(track, computeHeightField(track, bounds, roads), style);
  group.add(terrain.mesh);
  const builder: Builder = {
    group, track, bounds, roads, terrain, rng: createRng(1234 + track.count), density: quality.density,
  };
  const scenery = {
    city: cityScenery, coastal: coastalScenery, desert: desertScenery, alpine: alpineScenery,
    mixed: mixedScenery, airport: airportScenery,
  };
  scenery[track.config.theme](builder);
  horizonRing(builder, style);

  const sky = createSky(style);
  group.add(sky);

  const hemisphere = new THREE.HemisphereLight(style.hemisphere.sky, style.hemisphere.ground, style.hemisphere.intensity);
  group.add(hemisphere);
  const sunOffset = new THREE.Vector3(...style.sunDirection).normalize();
  // Keep shadows from getting absurdly long when the sun sits on the horizon.
  sunOffset.y = Math.max(sunOffset.y, 0.45);
  sunOffset.normalize().multiplyScalar(70);
  const sun = new THREE.DirectionalLight(style.sky.sun, style.sunIntensity);
  sun.castShadow = quality.shadows;
  const size = quality.tier === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(size, size);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -34;
  cam.right = cam.top = 34;
  cam.near = 10;
  cam.far = 150;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  group.add(sun, sun.target);

  let snow: THREE.Points | null = null;
  if (track.config.theme === 'alpine') {
    const count = Math.round(900 * quality.density);
    const rng = createRng(5);
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) data.set([(rng() - 0.5) * 60, rng() * 22, (rng() - 0.5) * 60], i * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data, 3));
    snow = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false }));
    snow.frustumCulled = false;
    group.add(snow);
  }
  const water = group.getObjectByName('water') as THREE.Mesh | undefined;

  return {
    group,
    style,
    sun,
    update(camera, focus, time, dt) {
      sky.position.copy(camera.position);
      sun.target.position.copy(focus);
      sun.position.copy(focus).add(sunOffset);
      if (snow) {
        const p = snow.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          let y = p.getY(i) - dt * (2.2 + (i % 5) * 0.25);
          if (y < 0) y += 22;
          p.setY(i, y);
          p.setX(i, p.getX(i) + Math.sin(time + i) * dt * 0.4);
        }
        p.needsUpdate = true;
        snow.position.set(camera.position.x, camera.position.y - 9, camera.position.z);
      }
      if (water) {
        const map = (water.material as THREE.MeshStandardMaterial).map!;
        map.offset.set((time * 0.006) % 1, (time * 0.011) % 1);
      }
    },
  };
}
