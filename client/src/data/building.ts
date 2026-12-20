/**
 * Dimensions of the building, in metres. Shared by the asset pipeline (which
 * generates the placeholder model) and the app (which needs floor heights and
 * home identifiers). Keep this file free of runtime imports.
 */
export const BUILDING = {
  homesFloors: 12,
  groundHeight: 5.2,
  floorHeight: 3.4,
  slab: 0.34,
  /** Glazing lines, front (+Z, south) and rear. */
  front: 7.5,
  rear: -7.5,
  balconyDepth: 1.7,
  orielWidth: 3.3,
  orielDepth: 2.8,
  /** Floors from this level up are set back and hold two homes instead of three. */
  crownFrom: 11,
} as const;

export interface HomeSlot {
  id: string;
  floor: number;
  index: number;
  x0: number;
  x1: number;
}

/** Height of the finished floor for a storey. 0 is the lobby, 13 is the roof. */
export function floorY(floor: number): number {
  return floor <= 0 ? 0 : BUILDING.groundHeight + (floor - 1) * BUILDING.floorHeight;
}

export const ROOF_LEVEL = BUILDING.homesFloors + 1;
export const ROOF_Y = floorY(ROOF_LEVEL);

/** Extent of a storey along X. */
export function floorExtent(floor: number): [number, number] {
  return floor >= BUILDING.crownFrom ? [-7.7, 16.5] : [-16.5, 16.5];
}

export function homeId(floor: number, index: number): string {
  return `${String(floor).padStart(2, '0')}${String(index + 1).padStart(2, '0')}`;
}

export function homesOnFloor(floor: number): HomeSlot[] {
  const [a, b] = floorExtent(floor);
  const count = floor >= BUILDING.crownFrom ? 2 : 3;
  const width = (b - a) / count;
  return Array.from({ length: count }, (_, index) => ({
    id: homeId(floor, index),
    floor,
    index,
    x0: a + index * width,
    x1: a + (index + 1) * width,
  }));
}

export const ALL_HOMES: HomeSlot[] = Array.from({ length: BUILDING.homesFloors }, (_, i) =>
  homesOnFloor(i + 1),
).flat();

/** Which of three positions a home's bay takes. It shifts from floor to floor. */
export const orielSlot = (home: HomeSlot): number => (home.floor * 2 + home.index * 2) % 3;

/** Extent of a home's bay along X. */
export function orielSpan(home: HomeSlot): [number, number] {
  const start = home.x0 + 0.55 + orielSlot(home) * 3.3 + (home.floor >= BUILDING.crownFrom ? 0.55 : 0);
  return [start, start + BUILDING.orielWidth];
}
