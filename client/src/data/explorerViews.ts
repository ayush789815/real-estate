import { BUILDING as B, ROOF_LEVEL, ROOF_Y, floorExtent, floorY, type HomeSlot } from './building.ts';
import type { Place } from './places.ts';

/** A camera position as an orbit around a point. Angles in radians, distances in metres. */
export interface View {
  target: [number, number, number];
  /** 0 looks from the south (the harbour), positive from the east. */
  azimuth: number;
  /** 0 looks straight down, π/2 is level. */
  polar: number;
  radius: number;
}

export const EXPLORER_FOV = 32;
const HALF = Math.tan((EXPLORER_FOV * Math.PI) / 360);

/** Extra space between storeys when the building is taken apart. */
export const SPREAD_GAP = 2.6;

/** Distance at which something this wide and tall fills the view. */
const fit = (width: number, height: number, aspect: number) =>
  Math.max(height / 2 / HALF, width / 2 / (HALF * aspect));

/** The camera's view of a place, for a canvas of any shape. */
export function viewOf({ floor, home }: Place, spread: boolean, aspect: number): View {
  if (floor === null) {
    const height = ROOF_Y + (spread ? SPREAD_GAP * ROOF_LEVEL : 0);
    return {
      target: [0, height / 2 - 1, 0],
      azimuth: -0.55,
      polar: spread ? 1.38 : 1.45,
      radius: fit(46, height + (aspect < 1 ? 27 : 17), aspect),
    };
  }
  const y = floorY(floor);
  if (home) {
    const x = (home.x0 + home.x1) / 2;
    return { target: [x, y, 0.8], azimuth: -0.4, polar: 0.78, radius: fit(home.x1 - home.x0 + 13, 24, aspect) };
  }
  const [a, b] = floorExtent(floor);
  return { target: [(a + b) / 2, y, -0.4], azimuth: -0.5, polar: 0.88, radius: fit(b - a + 13, 30, aspect) };
}

/** Where the camera is heading when the view dissolves into the home: low over its front door. */
export function approachTo(home: HomeSlot, aspect: number): View {
  const x = (home.x0 + home.x1) / 2;
  return { target: [x, floorY(home.floor) + 1, -2.5], azimuth: -0.2, polar: 0.62, radius: aspect < 1 ? 15 : 11 };
}

/** How far a storey has moved from where it stands, for each state of the building. */
export const spreadOffset = (storey: number): number => Math.max(0, storey) * SPREAD_GAP;
/** Enough to leave the picture from above; the storeys are hidden once they arrive. */
export const LIFT = B.floorHeight * 11;
