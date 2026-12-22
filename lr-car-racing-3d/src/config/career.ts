import type { DifficultyId } from './difficulty';
import type { TrackId } from './tracks';
import type { VehicleId } from './vehicles';

export interface CareerEvent {
  id: string;
  name: string;
  mode: 'circuit' | 'timetrial';
  trackId: TrackId;
  laps: number;
  opponents: number;
  difficulty: DifficultyId;
  /** Car class the rivals drive (also used for time-trial targets). */
  rivalCar: VehicleId;
  purse: number;
}

export interface Chapter {
  id: string;
  name: string;
  subtitle: string;
  requiredStars: number;
  events: CareerEvent[];
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: 'rookie', name: 'Rookie Cup', subtitle: 'Downtown basics', requiredStars: 0,
    events: [
      { id: 'r1', name: 'City Debut', mode: 'circuit', trackId: 'harbor', laps: 2, opponents: 3, difficulty: 'easy', rivalCar: 'ember', purse: 1200 },
      { id: 'r2', name: 'Harbor Clock', mode: 'timetrial', trackId: 'harbor', laps: 2, opponents: 0, difficulty: 'easy', rivalCar: 'ember', purse: 1000 },
      { id: 'r3', name: 'Rookie Final', mode: 'circuit', trackId: 'harbor', laps: 3, opponents: 5, difficulty: 'easy', rivalCar: 'ember', purse: 1600 },
    ],
  },
  {
    id: 'coast', name: 'Coastal Challenge', subtitle: 'Cliffs and palms', requiredStars: 4,
    events: [
      { id: 'c1', name: 'Cliffside Sprint', mode: 'circuit', trackId: 'coast', laps: 2, opponents: 4, difficulty: 'normal', rivalCar: 'ember', purse: 1800 },
      { id: 'c2', name: 'Golden Hour Trial', mode: 'timetrial', trackId: 'coast', laps: 2, opponents: 0, difficulty: 'normal', rivalCar: 'ember', purse: 1600 },
      { id: 'c3', name: 'Coastal Final', mode: 'circuit', trackId: 'coast', laps: 3, opponents: 5, difficulty: 'normal', rivalCar: 'shrike', purse: 2400 },
    ],
  },
  {
    id: 'desert', name: 'Desert Series', subtitle: 'Flat out in the heat', requiredStars: 10,
    events: [
      { id: 'd1', name: 'Dune Dash', mode: 'circuit', trackId: 'dunes', laps: 2, opponents: 5, difficulty: 'normal', rivalCar: 'shrike', purse: 2600 },
      { id: 'd2', name: 'Mirage Time Trial', mode: 'timetrial', trackId: 'dunes', laps: 2, opponents: 0, difficulty: 'normal', rivalCar: 'shrike', purse: 2200 },
      { id: 'd3', name: 'Muscle Showdown', mode: 'circuit', trackId: 'dunes', laps: 3, opponents: 5, difficulty: 'normal', rivalCar: 'ironclad', purse: 3200 },
    ],
  },
  {
    id: 'alpine', name: 'Alpine Championship', subtitle: 'The final climb', requiredStars: 17,
    events: [
      { id: 'a1', name: 'Hairpin Heat', mode: 'circuit', trackId: 'frost', laps: 2, opponents: 5, difficulty: 'normal', rivalCar: 'sidewinder', purse: 3400 },
      { id: 'a2', name: 'Frozen Clock', mode: 'timetrial', trackId: 'frost', laps: 2, opponents: 0, difficulty: 'hard', rivalCar: 'sidewinder', purse: 3000 },
      { id: 'a3', name: 'LR Grand Final', mode: 'circuit', trackId: 'frost', laps: 3, opponents: 5, difficulty: 'hard', rivalCar: 'sidewinder', purse: 5000 },
    ],
  },
];

export const CAREER_EVENTS: readonly CareerEvent[] = CHAPTERS.flatMap((c) => c.events);
export const MAX_STARS = CAREER_EVENTS.length * 3;

export function getEvent(id: string): CareerEvent | undefined {
  return CAREER_EVENTS.find((e) => e.id === id);
}
