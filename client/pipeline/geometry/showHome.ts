import type { ApartmentPlan, Item, Rect } from '../../src/data/apartments/plan.ts';
import { BUILDING, floorY, type HomeSlot } from '../../src/data/building.ts';
import { linear, type LampMark, type Mesher, type SurfaceOptions, type Tag, type Vec3 } from '../lib/mesher.ts';
import { remains } from '../rooms/surfaces.ts';
import { lampLight } from './interior.ts';

/**
 * A home's approved floor plan as simple shapes, for looking into from above in
 * the explorer. It shows where rooms and furniture are, not what they look like:
 * the rooms people walk through are separate files.
 */

const WALL = linear('#e9e3d8');
const OAK = linear('#9c7a55');
const STONE = linear('#cfc6b6');
const WALNUT = linear('#5b4231');
const LINEN = linear('#e4ddcf');
const FABRIC = linear('#8b9696');
const SAND = linear('#b4a68f');
const DARK = linear('#34383a');
const WHITE = linear('#eeebe4');

const DOOR = 2.4;
const TILED = /Bath|Utility|Kitchen|Foyer|Hall/;
/** The side of a seat or bed that stands against something. */
const BACK: Record<string, 'west' | 'east' | 'north' | 'south'> = {
  Living_Sofa: 'west',
  Living_Armchair: 'north',
  Master_Bed: 'west',
  Master_Armchair: 'south',
  Bedroom2_Bed: 'east',
  Bedroom3_Bed: 'east',
};
const FLAT = /Shower/;
const TALL = /Refrigerator|Ovens|Wardrobe|Coats|Storage/;

export function showHome(mesher: Mesher, plan: ApartmentPlan, home: HomeSlot, before: readonly LampMark[]): void {
  const tag: Tag = { material: 'Interior', floor: home.floor, home: home.id };
  const above: Tag = { material: 'Interior', floor: home.floor + 1 };
  const y = floorY(home.floor) + 0.012;
  const top = y + BUILDING.floorHeight - BUILDING.slab - 0.03;

  // The windows light up in the evening when they did before the plan was drawn in.
  const switchOn = (kind: string) => before.find((l) => l.room.startsWith(kind))?.threshold ?? 2;
  const times = { front: switchOn('living'), master: switchOn('bedroom'), rear: switchOn('rear') };
  const timeOf = (room: string) =>
    /^(Living|Dining|Kitchen|Foyer)$/.test(room) ? times.front : /^(Master|Dressing|MasterBath)$/.test(room) ? times.master : times.rear;

  for (const room of plan.rooms.filter((r) => !r.outside)) {
    const threshold = timeOf(room.id);
    const lamps = room.area.map(([x0, z0, x1, z1]) => ({
      at: [(x0 + x1) / 2, top - 0.45, (z0 + z1) / 2] as Vec3,
      power: Math.min(2.6, 0.9 + (x1 - x0) * (z1 - z0) * 0.09),
    }));
    for (const { at, power } of lamps) mesher.lamps.push({ floor: home.floor, home: home.id, room: room.id, at, power, threshold });
    const light = lampLight(lamps, 0.16);
    const options = (color: Vec3): SurfaceOptions => ({ color, light, threshold, cell: 0.9 });

    // The building already has the inside of the bay, with its window seat.
    const areas = room.area.filter((a) => a[1] < BUILDING.front - 0.1);
    for (const [x0, z0, x1, z1] of areas) {
      mesher.quad(tag, [x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], options(TILED.test(room.id) ? STONE : OAK));
      mesher.quad(above, [x0, top, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], options(WALL));
    }
    for (const item of plan.items.filter((i) => i.room === room.id && i.id !== 'Living_BaySeat')) furnish(mesher, tag, item, y, options);

    // The half of each wall that faces this room, so each side is lit by its own lamps.
    for (const wall of plan.walls) {
      for (const area of areas) wallSide(mesher, tag, plan, wall, area, y, top, options(WALL));
    }
  }

  const entrance = plan.doorways.find((d) => d.rooms.includes('Outside'));
  if (entrance) {
    const [x0, , x1, z1] = entrance.gap;
    mesher.box(tag, [x0, y, z1 - 0.05], [x1, y + DOOR, z1], { color: WALNUT, light: () => 0.5, threshold: times.front, cell: 0.9 });
  }

  // Wall tops, seen when the floors above are lifted off. They stop short of the outer walls.
  for (const [x0, z0, x1, z1] of plan.walls.filter((w) => w[0] > 5.62 && w[2] < 16.5 && w[1] > -7.4 && w[3] < 7.5)) {
    mesher.quad(tag, [x0, top - 0.004, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], { color: WALL, cell: 0.9, threshold: 2 });
  }
}

function wallSide(mesher: Mesher, tag: Tag, plan: ApartmentPlan, wall: Rect, room: Rect, y: number, top: number, options: SurfaceOptions): void {
  const [x0, z0, x1, z1] = wall;
  const touch = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const sides = [
    { at: x0, facing: -1, upright: true, meets: touch(room[2], x0) },
    { at: x1, facing: 1, upright: true, meets: touch(room[0], x1) },
    { at: z0, facing: -1, upright: false, meets: touch(room[3], z0) },
    { at: z1, facing: 1, upright: false, meets: touch(room[1], z1) },
  ];
  for (const { at: edge, facing, upright, meets } of sides) {
    if (!meets) continue;
    // Just clear of the building's own walls, or the two would flicker.
    const at = edge + facing * 0.012;
    const from = upright ? Math.max(z0, room[1]) : Math.max(x0, room[0]);
    const to = upright ? Math.min(z1, room[3]) : Math.min(x1, room[2]);
    if (to - from < 1e-6) continue;
    const doors = plan.doorways
      .filter(({ gap }) => gap[0] < x1 + 1e-6 && gap[2] > x0 - 1e-6 && gap[1] < z1 + 1e-6 && gap[3] > z0 - 1e-6)
      .map(({ gap }) => (upright ? ([gap[1], gap[3]] as const) : ([gap[0], gap[2]] as const)));
    const face = (a: number, b: number, low: number) => {
      const height: Vec3 = [0, top - low, 0];
      // quad() faces along u × v, so the direction along the wall sets which way it looks.
      if (upright) mesher.quad(tag, [at, low, facing > 0 ? b : a], [0, 0, facing > 0 ? a - b : b - a], height, options);
      else mesher.quad(tag, [facing > 0 ? a : b, low, at], [facing > 0 ? b - a : a - b, 0, 0], height, options);
    };
    for (const [a, b] of remains(from, to, doors)) face(a, b, y);
    for (const [a, b] of doors) if (Math.min(b, to) > Math.max(a, from)) face(Math.max(a, from), Math.min(b, to), y + DOOR);
  }
}

function furnish(mesher: Mesher, tag: Tag, item: Item, y: number, options: (color: Vec3) => SurfaceOptions): void {
  const [x0, z0, x1, z1] = item.area;
  const box = (min: Vec3, max: Vec3, color: Vec3) => mesher.box(tag, [min[0], y + min[1], min[2]], [max[0], y + max[1], max[2]], options(color));
  const block = (low: number, high: number, color: Vec3, inset = 0) => box([x0 + inset, low, z0 + inset], [x1 - inset, high, z1 - inset], color);
  /** A strip along the back of something, `depth` deep. */
  const along = (depth: number, low: number, high: number, color: Vec3) => {
    const back = BACK[item.id];
    if (back === 'west') box([x0, low, z0], [x0 + depth, high, z1], color);
    if (back === 'east') box([x1 - depth, low, z0], [x1, high, z1], color);
    if (back === 'north') box([x0, low, z0], [x1, high, z0 + depth], color);
    if (back === 'south') box([x0, low, z1 - depth], [x1, high, z1], color);
  };

  if (/_Bed$/.test(item.id)) {
    block(0.12, 0.5, LINEN, 0.02);
    along(0.09, 0, 1.15, WALNUT);
    const pillow = BACK[item.id] === 'west' ? [x0 + 0.14, x0 + 0.56] : [x1 - 0.56, x1 - 0.14];
    const middle = (z0 + z1) / 2;
    for (const [a, b] of [[z0 + 0.12, middle - 0.05], [middle + 0.05, z1 - 0.12]]) box([pillow[0], 0.5, a], [pillow[1], 0.63, b], WHITE);
    const foot = BACK[item.id] === 'west' ? [x0 + 0.75, x1] : [x0, x1 - 0.75];
    box([foot[0], 0.5, z0], [foot[1], 0.56, z1], SAND);
  } else if (/Sofa|Armchair/.test(item.id)) {
    block(0.1, 0.42, FABRIC);
    along(0.24, 0.42, 0.8, FABRIC);
  } else if (/Table|Desk$/.test(item.id)) {
    const high = /Coffee/.test(item.id) ? 0.36 : 0.75;
    block(high - 0.05, high, WALNUT);
    for (const x of [x0 + 0.06, x1 - 0.12]) for (const z of [z0 + 0.06, z1 - 0.12]) box([x, 0, z], [x + 0.06, high - 0.05, z + 0.06], WALNUT);
  } else if (/Chair|Stool/.test(item.id)) {
    const seat = /Stool/.test(item.id) ? 0.66 : 0.46;
    block(seat - 0.06, seat, FABRIC, 0.02);
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    box([cx - 0.03, 0, cz - 0.03], [cx + 0.03, seat - 0.06, cz + 0.03], DARK);
  } else if (FLAT.test(item.id)) {
    block(0.002, 0.03, WHITE);
  } else if (/_Bath$/.test(item.id)) {
    // A rim around a lower floor, so it reads as a bath from above.
    block(0, 0.2, WHITE, 0.07);
    box([x0, 0, z0], [x1, 0.56, z0 + 0.07], WHITE);
    box([x0, 0, z1 - 0.07], [x1, 0.56, z1], WHITE);
    box([x0, 0, z0 + 0.07], [x0 + 0.07, 0.56, z1 - 0.07], WHITE);
    box([x1 - 0.07, 0, z0 + 0.07], [x1, 0.56, z1 - 0.07], WHITE);
  } else if (/Television/.test(item.id)) {
    block(0, 0.4, OAK);
    box([x1 - 0.06, 0.75, z0 + 0.6], [x1 - 0.01, 1.65, z1 - 0.6], DARK);
  } else if (TALL.test(item.id)) {
    block(0, 2.4, /Refrigerator|Ovens/.test(item.id) ? DARK : OAK);
  } else if (/Hob|Island|Vanity|Sink|Laundry/.test(item.id)) {
    block(0, 0.86, item.id.startsWith('Kitchen') ? WALNUT : OAK, 0.02);
    block(0.86, 0.9, WHITE);
  } else {
    block(0, /Toilet/.test(item.id) ? 0.42 : 0.5, /Toilet/.test(item.id) ? WHITE : OAK);
  }
}
