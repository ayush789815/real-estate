import type { Home } from './homes.ts';
import { DECLINATION, LATITUDE, halfDay } from './sunPath.ts';

/**
 * When the sun shines straight at each side of the building. Only the sun's path
 * and the way a side faces count: shade from balconies, hills and other
 * buildings is left out. Hours are solar, so noon is when the sun is highest.
 */
export type Side = Home['faces'][number];

export interface Season {
  id: 'december' | 'october' | 'june';
  name: string;
  /** Latitude at which the sun stands overhead, in radians. */
  declination: number;
}

const TROPIC = (23.44 * Math.PI) / 180;
export const SEASONS: readonly Season[] = [
  { id: 'december', name: 'Shortest day, in December', declination: -TROPIC },
  { id: 'october', name: 'The day in the 3D view, in October', declination: DECLINATION },
  { id: 'june', name: 'Longest day, in June', declination: TROPIC },
];

/** From when to when, in solar hours. */
export function sunOn(side: Side, declination: number): readonly [from: number, to: number] {
  const day = halfDay(declination);
  if (side === 'east') return [12 - day, 12];
  if (side === 'west') return [12, 12 + day];
  // In summer the sun rises and sets behind the building, and comes round to the front in between.
  const front = (Math.acos(Math.min(1, Math.max(-1, Math.tan(declination) / Math.tan(LATITUDE)))) / Math.PI) * 12;
  return [12 - Math.min(day, front), 12 + Math.min(day, front)];
}

/** Available homes that face the same ways, nearest floors first. */
export const withLightLike = (home: Home, homes: readonly Home[]): Home[] =>
  homes
    .filter((h) => h.id !== home.id && h.status === 'available' && h.faces.join() === home.faces.join())
    .sort((a, b) => Math.abs(a.floor - home.floor) - Math.abs(b.floor - home.floor) || a.floor - b.floor);
