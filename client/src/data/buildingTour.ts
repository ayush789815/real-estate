import { BUILDING as B, ROOF_LEVEL, floorY } from './building.ts';
import { SPREAD_GAP } from './explorerViews.ts';
import type { Shot } from './heroShots.ts';
import { HOMES } from './homes.ts';
import { holdsOf, shotAt, type Angle } from './passages.ts';

/** The homepage's section about the building, and the one about its shared places. */
export interface Part {
  id: string;
  title: string;
  text: string;
  /** Screens of scrolling. */
  length: number;
}

const metres = (value: number) => value.toLocaleString('en-GB', { maximumFractionDigits: 1 });
const terrace = HOMES.find((h) => h.terrace > 0)!;

/** Everything said here is so in the model, and follows from its dimensions. */
export const PARTS_OF_BUILDING: readonly Part[] = [
  {
    id: 'floors',
    title: 'The building, floor by floor',
    text: 'A lobby at the bottom, twelve floors of homes and a roof. Three homes share a floor, and two at the top.',
    length: 2.6,
  },
  {
    id: 'bays',
    title: 'Bays that change places',
    text: `Each home has one bronze bay, ${metres(B.orielWidth)} metres wide and ${metres(B.orielDepth)} deep. It moves along from floor to floor. On the first ten, no bay stands above another.`,
    length: 1.6,
  },
  {
    id: 'corner',
    title: 'Corners made of glass',
    text: 'At both ends the outer wall stops short and the glass carries on round the corner. The balcony goes round with it.',
    length: 1.6,
  },
  {
    id: 'top',
    title: 'Two floors that step back',
    text: `The top two floors are shorter than those below. The roof this leaves free is the terrace of home ${terrace.id}, ${terrace.terrace} square metres.`,
    length: 1.6,
  },
];

const HOLDS = holdsOf(PARTS_OF_BUILDING.map((p) => p.length));
const [FLOORS_HOLD, BAYS, CORNER, TOP] = HOLDS;

/** While the first words rest the storeys come apart; before the second ones they are back. */
const APART = { from: 0.015, open: FLOORS_HOLD[1] * 0.62, shut: FLOORS_HOLD[1], back: (FLOORS_HOLD[1] + BAYS[0]) / 2 };
const share = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
/** How far the building has been taken apart, 0 to 1. */
export const apartAt = (progress: number): number => share(progress, APART.from, APART.open) * (1 - share(progress, APART.shut, APART.back));

/** How far a storey has risen, in metres. The top goes first, so that no storey ever runs into the next. */
export function riseOf(storey: number, apart: number): number {
  const late = (1 - storey / ROOF_LEVEL) * 0.45;
  const t = share(apart, late, late + 0.55);
  return storey * SPREAD_GAP * t * t * (3 - 2 * t);
}

type Point = readonly [number, number, number];
const [WHOLE, ASUNDER, BAY, EDGE, STEP]: Point[] = [
  [0, 23, 0],
  [0, 40, 0],
  [0, floorY(7) + 1, B.front],
  [16.5, floorY(6) + 1.5, B.front],
  [-9, floorY(11) + 2, 1],
];

const pathOf = (whole: Angle, apart: Angle, bay: Angle, edge: Angle, across: Angle, step: Angle): Shot[] => {
  const slowly = (angle: Angle): Angle => ({ ...angle, azimuth: angle.azimuth * 0.9, distance: angle.distance * 0.94 });
  return [
    { ...shotAt(WHOLE, whole), at: 0 },
    // Back before the storeys rise, or the top ones would leave the picture.
    { ...shotAt(ASUNDER, apart), at: APART.open * 0.6 },
    { ...shotAt(ASUNDER, { ...apart, azimuth: apart.azimuth * 0.75 }), at: APART.shut },
    { ...shotAt(BAY, bay), at: BAYS[0] },
    { ...shotAt(BAY, slowly(bay)), at: BAYS[1] },
    { ...shotAt(EDGE, edge), at: CORNER[0] },
    { ...shotAt(EDGE, slowly(edge)), at: CORNER[1] },
    // Out over the quay, or the way to the other end would lead through the building.
    { ...shotAt(WHOLE, across), at: (CORNER[1] + TOP[0]) / 2 },
    { ...shotAt(STEP, step), at: TOP[0] },
    { ...shotAt(STEP, slowly(step)), at: TOP[1] },
  ];
};

export const BUILDING_SHOTS = {
  landscape: pathOf(
    { azimuth: 0.35, above: -6, distance: 100, right: 16, up: 0, fov: 34 },
    { azimuth: 0.5, above: 6, distance: 150, right: 26, up: 0, fov: 34 },
    { azimuth: -0.5, above: -4, distance: 24, right: 3.5, up: -0.5, fov: 40 },
    { azimuth: 0.95, above: 1, distance: 22, right: 4, up: 0, fov: 40 },
    { azimuth: 0, above: 16, distance: 56, right: 6, up: -8, fov: 38 },
    { azimuth: -1.05, above: 12, distance: 42, right: 7, up: 1, fov: 38 },
  ),
  portrait: pathOf(
    { azimuth: 0.35, above: -4, distance: 130, right: 0, up: 12, fov: 44 },
    { azimuth: 0.5, above: 4, distance: 205, right: 0, up: 24, fov: 44 },
    { azimuth: -0.5, above: -3, distance: 25, right: 0, up: 5, fov: 46 },
    { azimuth: 0.95, above: 1, distance: 25, right: 0, up: 5, fov: 46 },
    { azimuth: 0, above: 16, distance: 66, right: 0, up: 0, fov: 46 },
    { azimuth: -1.05, above: 12, distance: 46, right: 0, up: 9, fov: 46 },
  ),
};

/** Afternoon, from one o'clock on. */
const HOURS = { from: 13, to: 16.6, shared: 17.7 };
export const buildingHour = (progress: number): number => HOURS.from + (HOURS.to - HOURS.from) * progress;

/** What everyone who lives there can use, as far as the model has it. */
export const SHARED_PLACES: readonly { name: string; text: string }[] = [
  { name: 'The lobby', text: 'Glass towards the harbour, a bronze doorway and a cedar wall.' },
  { name: 'The quay', text: 'Stone paving, trees, planted beds, and benches that face the water.' },
  { name: 'The steps and the deck', text: 'Broad steps into the water, beside a cedar bathing deck.' },
];
export const SHARED_LENGTHS: readonly number[] = [2.4];

/** From where the section about the building ends, down to the water, and there it stays. */
const down = (from: readonly Shot[], quay: Omit<Shot, 'at'>): Shot[] => [
  { ...from.at(-1)!, at: 0 },
  { ...quay, at: 0.45 },
  { ...quay, at: 1 },
];
export const SHARED_SHOTS = {
  landscape: down(BUILDING_SHOTS.landscape, { position: [20, 4.2, 52], target: [-7, 4.6, 6], fov: 36 }),
  portrait: down(BUILDING_SHOTS.portrait, { position: [14, 6, 64], target: [1, -7, 8], fov: 46 }),
};
export const sharedHour = (progress: number): number => HOURS.to + (HOURS.shared - HOURS.to) * share(progress, 0, 0.45);
