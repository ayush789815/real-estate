import { FLOORS, findHome, type Home } from './homes.ts';

/** What the explorer is showing. The address is the only place this is kept. */
export interface Place {
  /** The floor that has been opened, or null for the whole building. */
  floor: number | null;
  home: Home | null;
}

/** Reads the end of /homes/…: nothing, `floor-6` or `0603`. Anything else is no place at all. */
export function parsePlace(segment: string | undefined): Place | null {
  if (!segment) return { floor: null, home: null };
  const floor = /^floor-([1-9]\d?)$/.exec(segment);
  if (floor) return FLOORS.includes(Number(floor[1])) ? { floor: Number(floor[1]), home: null } : null;
  const home = findHome(segment);
  return home ? { floor: home.floor, home } : null;
}

export const BUILDING_PATH = '/homes';
export const floorPath = (floor: number) => `/homes/floor-${floor}`;
export const homePath = (id: string) => `/homes/${id}`;
/** The page about one home. */
export const detailsPath = (id: string) => `/homes/${id}/details`;
