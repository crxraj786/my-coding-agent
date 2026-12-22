/**
 * Road, kerbs, run-off and barriers, generated from the same samples the physics
 * uses so that what you see is exactly what you hit.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mod } from '../core/math';
import { KERB_WIDTH, type Track } from '../track/track';
import { bannerTexture, barrierTexture, canvas, checkerTexture, css, kerbTexture, noiseTexture, roadTexture, texture } from './textures';
import type { ThemeStyle } from './themes';

const CHUNKS = 8;
export const WALL_HEIGHT = 1.05;
export const TUNNEL_HEIGHT = 6.2;

/** A point of a cross-section: lateral offset, height above the road and texture u. */
type Lane = [d: number, y: number, u: number];

/** Extrudes a cross-section along a run of samples (indices may exceed the lap). */
export function ribbon(
  track: Track, from: number, to: number, lanes: (i: number) => Lane[], vLength: number,
): THREE.BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  // Snap the repeat so the texture closes seamlessly at the start line.
  const vScale = Math.max(1, Math.round(track.length / vLength)) / track.length;
  let columns = 0;
  for (let k = from; k <= to; k++) {
    const i = mod(k, track.count);
    const section = lanes(i);
    columns = section.length;
    for (const [d, y, u] of section) {
      position.push(track.px[i]! + track.rx[i]! * d, track.py[i]! + y, track.pz[i]! + track.rz[i]! * d);
      uv.push(u, k * track.spacing * vScale);
    }
  }
  for (let r = 0; r < to - from; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = r * columns + c;
      const b = a + 1;
      const d = a + columns;
      const e = d + 1;
      index.push(a, b, d, b, e, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Splits the lap into pieces so off-screen parts are culled. */
function chunks(track: Track): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let c = 0; c < CHUNKS; c++) {
    out.push([Math.floor((c * track.count) / CHUNKS), Math.floor(((c + 1) * track.count) / CHUNKS)]);
  }
  return out;
}

/** Contiguous runs of samples where `test` holds. */
function runs(track: Track, test: (i: number) => boolean): Array<[number, number]> {
  const n = track.count;
  let start = 0;
  while (start < n && test(start)) start++;
  if (start === n) return [[0, n]];
  const out: Array<[number, number]> = [];
  let open = -1;
  for (let k = start; k <= start + n; k++) {
    const on = test(mod(k, n));
    if (on && open < 0) open = k;
    if (!on && open >= 0) {
      out.push([open, k]);
      open = -1;
    }
  }
  return out;
}

export function tunnelRange(track: Track): [number, number] | null {
  const t = track.config.tunnel;
  return t ? [Math.floor(t[0] * track.count), Math.floor(t[1] * track.count)] : null;
}

function add(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = shadow;
  mesh.matrixAutoUpdate = false;
  group.add(mesh);
  return mesh;
}

function chevronTexture(right: boolean): THREE.CanvasTexture {
  const [el, ctx] = canvas(192, 96);
  ctx.fillStyle = '#c4121f';
  ctx.fillRect(0, 0, 192, 96);
  ctx.strokeStyle = '#f4f6f8';
  ctx.lineWidth = 18;
  ctx.lineJoin = 'miter';
  for (let x = 30; x < 170; x += 52) {
    ctx.beginPath();
    ctx.moveTo(right ? x : x + 34, 14);
    ctx.lineTo(right ? x + 34 : x, 48);
    ctx.lineTo(right ? x : x + 34, 82);
    ctx.stroke();
  }
  return texture(el, false);
}

export function buildTrack(track: Track, style: ThemeStyle): THREE.Group {
  const group = new THREE.Group();
  const hw = track.halfWidth;

  const road = new THREE.MeshStandardMaterial({
    map: roadTexture(style.road.base, style.road.line, style.road.center), roughness: 0.82, metalness: 0.02,
  });
  const wet = new THREE.MeshStandardMaterial({
    color: 0x8f97a6, roughness: 0.16, metalness: 0.35, transparent: true, opacity: 0.6, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 1.4,
  });
  const runoff = new THREE.MeshStandardMaterial({
    map: noiseTexture(style.runoff.base, style.runoff.speckles, 3), roughness: 0.95,
  });
  const kerb = new THREE.MeshStandardMaterial({
    map: kerbTexture('#c4121f', '#eef0f3'), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1,
  });
  const barrierMap = barrierTexture(style.wall.body, style.wall.stripe, style.wall.accent);
  const barrier = new THREE.MeshStandardMaterial({ map: barrierMap, roughness: 0.7, side: THREE.DoubleSide });
  if (style.wall.glow) {
    barrier.emissive = new THREE.Color(0xffffff);
    barrier.emissiveMap = barrierTexture('#000000', style.wall.stripe, style.wall.accent);
    barrier.emissiveIntensity = style.wall.glow;
  }

  const across = (): Lane[] => [[-hw, 0, 0], [-hw / 2, 0.012, 0.25], [0, 0.02, 0.5], [hw / 2, 0.012, 0.75], [hw, 0, 1]];

  for (const [from, to] of chunks(track)) {
    add(group, ribbon(track, from, to, across, 16), road);
    for (const side of [-1, 1] as const) {
      const wall = (i: number) => (side > 0 ? track.wallRight[i]! : track.wallLeft[i]!) * side;
      add(group, ribbon(track, from, to, (i) => {
        const lanes: Lane[] = [[side * hw, 0, 0], [wall(i), -0.01, (Math.abs(wall(i)) - hw) / 4]];
        return side > 0 ? lanes : lanes.reverse();
      }, 4), runoff);
      // Inner face, cap and an outer skirt that doubles as the embankment.
      add(group, ribbon(track, from, to, (i) => [
        [wall(i), -0.05, 0], [wall(i), WALL_HEIGHT, 1], [wall(i) + side * 0.45, WALL_HEIGHT, 0.86],
        [wall(i) + side * 0.5, -0.05, 0.1], [wall(i) + side * 1.4, -7, 0.02],
      ], 8), barrier, false);
    }
  }

  for (const [from, to] of runs(track, (i) => track.kerb[i] === 1)) {
    for (const side of [-1, 1] as const) {
      add(group, ribbon(track, from, to, () => {
        const lanes: Lane[] = [[side * hw, 0.02, 0], [side * (hw + KERB_WIDTH * 0.6), 0.075, 0.6], [side * (hw + KERB_WIDTH), 0.02, 1]];
        return side > 0 ? lanes : lanes.reverse();
      }, 4), kerb);
    }
  }
  for (const [from, to] of runs(track, (i) => track.wet[i] === 1)) {
    add(group, ribbon(track, from, to, () => [[-hw + 0.3, 0.018, 0], [0, 0.035, 0.5], [hw - 0.3, 0.018, 1]], 16), wet);
  }

  addStartArea(group, track, style);
  addCornerSigns(group, track);
  const tunnel = tunnelRange(track);
  if (tunnel) addTunnel(group, track, tunnel);
  group.updateMatrixWorld(true);
  return group;
}

function addStartArea(group: THREE.Group, track: Track, style: ThemeStyle): void {
  const hw = track.halfWidth;
  const line = new THREE.MeshStandardMaterial({
    map: checkerTexture(Math.round(hw * 2), 3), roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3,
  });
  const lineGeometry = ribbon(track, 0, 2, () => [[-hw, 0.03, 0], [hw, 0.03, 1]], 4);
  const uv = lineGeometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let row = 0; row < 3; row++) for (let c = 0; c < 2; c++) uv.setY(row * 2 + c, row / 2);
  add(group, lineGeometry, line);

  // Painted grid boxes.
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8ebef, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  const boxes: THREE.BufferGeometry[] = [];
  for (let slot = 0; slot < 6; slot++) {
    const grid = track.gridSlot(slot);
    const p = track.pointAt(grid.s + 2.6, grid.d);
    const bar = new THREE.PlaneGeometry(2.6, 0.22).rotateX(-Math.PI / 2).rotateY(p.yaw);
    bar.translate(p.x, p.y + 0.035, p.z);
    boxes.push(bar);
  }
  add(group, mergeGeometries(boxes)!, paint);

  const start = track.pointAt(1, 0);
  const gantry = new THREE.Group();
  gantry.position.set(start.x, start.y, start.z);
  gantry.rotation.y = start.yaw;
  const steel = new THREE.MeshStandardMaterial({ color: 0x3a414c, metalness: 0.8, roughness: 0.35 });
  const span = Math.min(track.wallLeft[0]!, track.wallRight[0]!) - 0.3;
  for (const x of [-span, span]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.6, 0.45), steel);
    post.position.set(x, 3.3, 0);
    post.castShadow = true;
    gantry.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.45, 1.7, 0.4), steel);
  beam.position.y = 6.1;
  gantry.add(beam);
  const banner = new THREE.MeshBasicMaterial({
    map: bannerTexture('LR CAR RACING', track.config.name.toUpperCase(), css(style.accent)), toneMapped: false,
  });
  for (const face of [-1, 1]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(11, span * 1.7), 1.6), banner);
    sign.position.set(0, 6.1, face * 0.22);
    if (face < 0) sign.rotation.y = Math.PI;
    gantry.add(sign);
  }
  group.add(gantry);
}

/** Chevron boards around the outside of tight corners help the driver read the road. */
function addCornerSigns(group: THREE.Group, track: Track): void {
  const boards: Record<'left' | 'right', THREE.BufferGeometry[]> = { left: [], right: [] };
  const step = Math.max(1, Math.round(13 / track.spacing));
  for (let i = 0; i < track.count; i += step) {
    const k = track.curvature[i]!;
    if (Math.abs(k) < 1 / 75) continue;
    // Positive curvature is a left turn, so its outside is the right-hand side.
    const side = k > 0 ? 1 : -1;
    const d = side * ((side > 0 ? track.wallRight[i]! : track.wallLeft[i]!) + 0.25);
    const yaw = Math.atan2(track.tx[i]!, track.tz[i]!);
    // Angled toward oncoming traffic.
    const board = new THREE.PlaneGeometry(2.4, 1.2).rotateY(Math.PI - side * 0.55).rotateY(yaw);
    board.translate(track.px[i]! + track.rx[i]! * d, track.py[i]! + 1.75, track.pz[i]! + track.rz[i]! * d);
    boards[k > 0 ? 'left' : 'right'].push(board);
  }
  for (const turn of ['left', 'right'] as const) {
    if (!boards[turn].length) continue;
    const material = new THREE.MeshBasicMaterial({ map: chevronTexture(turn === 'right'), side: THREE.DoubleSide });
    add(group, mergeGeometries(boards[turn])!, material, false);
  }
}

function addTunnel(group: THREE.Group, track: Track, [from, to]: [number, number]): void {
  const shell = new THREE.MeshStandardMaterial({
    map: noiseTexture('#39404c', ['#2c323c', '#474f5d'], 3, 9), roughness: 0.9, side: THREE.DoubleSide,
    emissive: new THREE.Color(0x0b1220),
  });
  const light = new THREE.MeshBasicMaterial({ color: 0x9fdcff, side: THREE.DoubleSide, toneMapped: false });
  const section = (i: number): Lane[] => {
    const l = track.wallLeft[i]! + 0.3;
    const r = track.wallRight[i]! + 0.3;
    const top = TUNNEL_HEIGHT;
    return [
      [-l, WALL_HEIGHT, 0], [-l, top - 1.4, 0.8], [-l + 1.8, top, 1.4], [0, top + 0.5, 2.4],
      [r - 1.8, top, 3.4], [r, top - 1.4, 4], [r, WALL_HEIGHT, 4.8],
    ];
  };
  add(group, ribbon(track, from, to, section, 6), shell, false);
  for (let k = from + 2; k < to - 2; k += 4) {
    for (const d of [-3.2, 3.2]) {
      add(group, ribbon(track, k, k + 2, () => [[d - 0.18, TUNNEL_HEIGHT - 0.02, 0], [d + 0.18, TUNNEL_HEIGHT - 0.02, 1]], 2), light, false);
    }
  }
  const frame = new THREE.MeshStandardMaterial({ color: 0x8f99a8, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide });
  for (const k of [from, to - 1]) {
    add(group, ribbon(track, k, k + 1, (i) => {
      const lanes = section(i);
      return lanes.map(([d, y, u]) => [d * 1.04, y + 0.12, u] as Lane);
    }, 2), frame, false);
  }
}
