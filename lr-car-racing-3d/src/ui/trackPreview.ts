/** Top-down track outlines drawn from the same data the race uses. */
import { getTrack, type TrackId } from '../config/tracks';
import { Track } from '../track/track';

const cache = new Map<TrackId, Track>();

export function loadTrack(id: TrackId): Track {
  let track = cache.get(id);
  if (!track) cache.set(id, (track = new Track(getTrack(id))));
  return track;
}

export interface Mapping {
  x(worldX: number): number;
  y(worldZ: number): number;
}

/** Fits the track into a box. Screen x is -world x so left turns stay left. */
export function fitTrack(track: Track, width: number, height: number, padding: number): Mapping {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < track.count; i++) {
    minX = Math.min(minX, -track.px[i]!);
    maxX = Math.max(maxX, -track.px[i]!);
    minZ = Math.min(minZ, -track.pz[i]!);
    maxZ = Math.max(maxZ, -track.pz[i]!);
  }
  const scale = Math.min((width - padding * 2) / (maxX - minX), (height - padding * 2) / (maxZ - minZ));
  const ox = (width - (maxX - minX) * scale) / 2;
  const oy = (height - (maxZ - minZ) * scale) / 2;
  return { x: (wx) => ox + (-wx - minX) * scale, y: (wz) => oy + (-wz - minZ) * scale };
}

export function drawOutline(context: CanvasRenderingContext2D, track: Track, map: Mapping, line: number, color: string): void {
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.beginPath();
  for (let i = 0; i <= track.count; i += 2) {
    const k = i % track.count;
    const x = map.x(track.px[k]!);
    const y = map.y(track.pz[k]!);
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.strokeStyle = 'rgba(0,0,0,0.65)';
  context.lineWidth = line + 4;
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = line;
  context.stroke();
  context.fillStyle = '#ff2b3d';
  context.beginPath();
  context.arc(map.x(track.px[0]!), map.y(track.pz[0]!), line * 1.4, 0, Math.PI * 2);
  context.fill();
}

export function trackOutline(id: TrackId, width: number, height: number, color = '#dfe6f0'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const context = canvas.getContext('2d')!;
  context.scale(ratio, ratio);
  const track = loadTrack(id);
  drawOutline(context, track, fitTrack(track, width, height, 8), 2.6, color);
  return canvas;
}
