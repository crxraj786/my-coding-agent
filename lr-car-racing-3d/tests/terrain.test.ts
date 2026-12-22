import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/config/tracks';
import { RoadIndex, computeHeightField, heightAt, trackBounds } from '../src/render/terrain';
import { Track } from '../src/track/track';

describe('terrain', () => {
  it.each(TRACKS.map((t) => t.id))('%s never pokes through the road or run-off', (id) => {
    const track = new Track(TRACKS.find((t) => t.id === id)!);
    const field = computeHeightField(track, trackBounds(track), new RoadIndex(track));
    let worst = -Infinity;
    for (let i = 0; i < track.count; i++) {
      for (let k = -8; k <= 8; k++) {
        const wall = k > 0 ? track.wallRight[i]! : track.wallLeft[i]!;
        const d = (k / 8) * wall;
        const x = track.px[i]! + track.rx[i]! * d;
        const z = track.pz[i]! + track.rz[i]! * d;
        worst = Math.max(worst, heightAt(field, x, z) - track.py[i]!);
      }
    }
    expect(worst).toBeLessThan(-0.05);
  });
});
