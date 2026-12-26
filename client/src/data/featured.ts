import { BUILDING as B, floorY } from './building.ts';
import { LANDSCAPE, PORTRAIT, type Shot } from './heroShots.ts';
import { findHome, type Home } from './homes.ts';
import { DAY } from './day.ts';

/** Homes on the homepage, each at the hour it is at its best. */
export interface Featured {
  home: Home;
  /** Solar hour. */
  hour: number;
  title: string;
  text: string;
}

const home = (id: string): Home => {
  const found = findHome(id);
  if (!found) throw new Error(`There is no home ${id}`);
  return found;
};

export const FEATURED: readonly Featured[] = [
  {
    home: home('0603'),
    hour: 9.2,
    title: '0603 for the morning',
    text: 'On the east corner of the sixth floor. The sun comes in from the side at sunrise and stays on that glass until noon.',
  },
  {
    home: home('1002'),
    hour: 12.4,
    title: '1002 for the middle of the day',
    text: 'In the centre of the tenth floor, looking straight across the harbour. At noon the sun is directly in front of it.',
  },
  {
    home: home('1101'),
    hour: 16.5,
    title: '1101 for the evening',
    text: 'On the west corner of the eleventh floor, beside its own roof terrace. That side has the sun from noon until it sets.',
  },
];

/** Where along the section the words about each home rest at the foot of the screen. Follows from the lengths in ByLight. */
export const HOLDS: readonly (readonly [from: number, to: number])[] = [
  [0.21, 0.4],
  [0.51, 0.7],
  [0.81, 1],
];

interface Angle {
  /** From straight in front, in radians; positive is from the east. */
  azimuth: number;
  /** Metres above the home. */
  above: number;
  distance: number;
  /** Metres the home sits to the right of the middle of the picture, and above it. */
  right: number;
  up: number;
  fov: number;
}

function shotOf({ x0, x1, floor }: Home, { azimuth, above, distance, right, up, fov }: Angle): Omit<Shot, 'at'> {
  const [x, y, z] = [(x0 + x1) / 2, floorY(floor) + B.floorHeight / 2, B.front];
  const [sin, cos] = [Math.sin(azimuth), Math.cos(azimuth)];
  return {
    position: [x + sin * distance - cos * right, y + above, z + cos * distance + sin * right],
    target: [x - cos * right, y - up, z + sin * right],
    fov,
  };
}

const WIDE: readonly Angle[] = [
  { azimuth: 0.72, above: 3, distance: 36, right: 6.5, up: 0.5, fov: 34 },
  { azimuth: -0.12, above: 1.5, distance: 40, right: 7, up: 0.5, fov: 34 },
  { azimuth: -0.8, above: 9, distance: 42, right: 9, up: 1, fov: 36 },
];
const TALL: readonly Angle[] = [
  { azimuth: 0.72, above: 3, distance: 40, right: 0, up: 8, fov: 44 },
  { azimuth: -0.12, above: 1.5, distance: 40, right: 0, up: 8, fov: 44 },
  { azimuth: -0.8, above: 9, distance: 42, right: 1, up: 8, fov: 44 },
];

/** From where the hero ends, across the water to the east while the day runs back to morning, then from home to home. */
const path = (hero: readonly Shot[], across: Omit<Shot, 'at'>, angles: readonly Angle[]): Shot[] => [
  { ...hero.at(-1)!, at: 0 },
  { ...across, at: 0.11 },
  // Two shots of each: while the words rest the camera only moves in a little.
  ...FEATURED.flatMap(({ home }, i) => [
    { ...shotOf(home, angles[i]), at: HOLDS[i][0] },
    { ...shotOf(home, { ...angles[i], azimuth: angles[i].azimuth * 0.92, distance: angles[i].distance * 0.94 }), at: HOLDS[i][1] },
  ]),
];
export const LIGHT_SHOTS = {
  landscape: path(LANDSCAPE, { position: [8, 14, 86], target: [-4, 21, 2], fov: 36 }, WIDE),
  portrait: path(PORTRAIT, { position: [6, 16, 104], target: [2, 16, 2], fov: 42 }, TALL),
};

const smooth = (t: number) => t * t * (3 - 2 * t);

/** The hour, from the scroll: it rests while a home is shown and moves on in between. */
export function lightHour(progress: number): number {
  let [left, before] = [0, DAY.end as number];
  for (const [i, { hour }] of FEATURED.entries()) {
    const [from, to] = HOLDS[i];
    if (progress <= from) return before + (hour - before) * smooth(Math.max(0, (progress - left) / (from - left)));
    if (progress <= to) return hour;
    [left, before] = [to, hour];
  }
  return before;
}
