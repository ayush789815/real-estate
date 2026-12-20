import { ALL_HOMES, BUILDING as B, floorExtent, floorY, type HomeSlot } from './building.ts';
import { SITE } from './site.ts';

/**
 * SAMPLE DATA. Availability, bedrooms and bathrooms are invented until the
 * sales database exists. Sizes follow from the building's own dimensions.
 */
export type HomeStatus = 'available' | 'sold';

export interface Home extends HomeSlot {
  status: HomeStatus;
  bedrooms: number;
  bathrooms: number;
  /** Square metres, including the bay. */
  area: number;
  /** Square metres of balcony inside its railing, and of roof terrace where there is one. */
  balcony: number;
  terrace: number;
  /** Directions its windows face, main one first. Every home also has windows to the north. */
  faces: ('south' | 'east' | 'west')[];
}

const SOLD = new Set([
  '0101', '0103', '0202', '0203', '0301', '0402', '0403', '0501',
  '0602', '0701', '0703', '0802', '0903', '1001', '1202',
]);

/** Clear width of a balcony inside its railing, and of the part that wraps round a glazed corner. */
const BALCONY = { depth: B.balconyDepth - 0.15, corner: 1.12 * 5.82 };

function describe(slot: HomeSlot, homesBeside: number): Home {
  const width = slot.x1 - slot.x0;
  const first = slot.index === 0;
  const last = slot.index === homesBeside - 1;
  // The lower, wider roof belongs to the first home on the floor that steps back.
  const setback = slot.floor === B.crownFrom && first ? floorExtent(slot.floor)[0] - floorExtent(slot.floor - 1)[0] : 0;
  const faces: Home['faces'] = ['south', ...(first ? (['west'] as const) : []), ...(last ? (['east'] as const) : [])];
  // On the stepped floor the western corner belongs to the terrace instead.
  const corners = faces.length - 1 - (setback > 0 ? 1 : 0);
  const front = width - B.orielWidth - 0.12 * (3 - faces.length) + 0.15 * (faces.length - 1);
  return {
    ...slot,
    status: SOLD.has(slot.id) ? 'sold' : 'available',
    bedrooms: 3,
    bathrooms: 2,
    area: Math.round(width * (B.front - B.rear) + B.orielWidth * B.orielDepth),
    balcony: Math.round(front * BALCONY.depth + corners * BALCONY.corner),
    terrace: Math.round(setback * (B.front - B.rear)),
    faces,
  };
}

export const HOMES: Home[] = ALL_HOMES.map((slot) =>
  describe(slot, ALL_HOMES.filter((h) => h.floor === slot.floor).length),
);

export const FLOORS = Array.from({ length: B.homesFloors }, (_, i) => i + 1);

export const homesOn = (floor: number): Home[] => HOMES.filter((h) => h.floor === floor);
export const findHome = (id: string): Home | undefined => HOMES.find((h) => h.id === id);
export const countAvailable = (homes: readonly Home[]): number => homes.filter((h) => h.status === 'available').length;

/** Metres from the water to the eyes of someone standing on a floor. */
export const eyeLevel = (floor: number): number => Math.round(floorY(floor) + 1.6 - SITE.waterLevel);
