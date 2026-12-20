import { CORNER_BAY } from '../../src/data/apartments/cornerBay.ts';
import {
  BUILDING as B,
  ROOF_LEVEL,
  floorExtent,
  floorY,
  homesOnFloor,
  orielSlot,
  orielSpan,
  type HomeSlot,
} from '../../src/data/building.ts';
import { linear, Mesher, type Tag, type Vec3 } from '../lib/mesher.ts';
import { between, createRng, type Rng } from '../lib/random.ts';
import { shrub } from './foliage.ts';
import { curtain, room } from './interior.ts';
import { showHome } from './showHome.ts';

const EDGE = B.front + B.balconyDepth;
const SIDE_WALL_END = 3.5;
const WING = 1.2;
const SLOT = { from: -3.4, to: -1.4 };
const CONCRETE: Vec3 = linear('#cfcac0');
const BRONZE: Vec3 = [1, 1, 1];
const GREEN: Vec3 = linear('#6f8350');

/** Complement of `holes` within [a, b]. */
function gaps(a: number, b: number, holes: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  let x = a;
  for (const [h0, h1] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (h0 > x + 0.02) out.push([x, h0]);
    x = Math.max(x, h1);
  }
  if (b > x + 0.02) out.push([x, b]);
  return out;
}

export function buildTower(mesher: Mesher): void {
  const rng = createRng(20);
  buildGround(mesher, rng);
  for (let floor = 1; floor <= B.homesFloors; floor++) buildFloor(mesher, rng, floor);
  buildRoof(mesher, rng);
}

/** A storey's slab carries the storey's own floor and covers everything on the one below. */
function slab(mesher: Mesher, floor: number): void {
  const concrete: Tag = { material: 'Concrete', floor };
  const [a, b] = floorExtent(Math.max(1, floor - 1));
  const y1 = floorY(floor);
  const y0 = y1 - B.slab;
  const o = { color: CONCRETE };
  mesher.box(concrete, [a - 0.15, y0, B.rear - 0.15], [b + 0.15, y1, EDGE], o);
  mesher.box(concrete, [a - 0.15 - WING, y0, SIDE_WALL_END - 0.3], [a - 0.15, y1, EDGE], { ...o, skip: ['+x'] });
  mesher.box(concrete, [b + 0.15, y0, SIDE_WALL_END - 0.3], [b + 0.15 + WING, y1, EDGE], { ...o, skip: ['-x'] });
  // Cedar soffit over the balcony below.
  const timber: Tag = { material: 'Timber', floor };
  mesher.quad(timber, [a - 1.1, y0 - 0.012, B.front + 0.05], [b - a + 2.2, 0, 0], [0, 0, B.balconyDepth - 0.2]);
}

function glazing(mesher: Mesher, floor: number, home: string | undefined, a: Vec3, b: Vec3, height: number, pane = 1.85): void {
  const glass: Tag = { material: 'Glass', floor, home };
  const bronze: Tag = { material: 'Bronze', floor, home };
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const run = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(run / pane));
  const y0 = a[1];
  const y1 = y0 + height;
  mesher.quad(glass, [a[0], y0, a[2]], [dx, 0, dz], [0, height, 0], { cell: 100 });
  const t = 0.035;
  const depth = 0.07;
  const ux = dx / run;
  const uz = dz / run;
  const post = (s: number, half: number) => {
    const cx = a[0] + ux * s;
    const cz = a[2] + uz * s;
    const ex = Math.abs(ux) * half + Math.abs(uz) * depth;
    const ez = Math.abs(uz) * half + Math.abs(ux) * depth;
    mesher.box(bronze, [cx - ex, y0, cz - ez], [cx + ex, y1, cz + ez], { cell: 1.6, color: BRONZE });
  };
  for (let i = 0; i <= n; i++) post((run * i) / n, t);
  for (const [r0, r1] of [[y0, y0 + 0.06], [y1 - 0.08, y1]]) {
    const ex = Math.abs(uz) * depth;
    const ez = Math.abs(ux) * depth;
    mesher.box(
      bronze,
      [Math.min(a[0], b[0]) - ex, r0, Math.min(a[2], b[2]) - ez],
      [Math.max(a[0], b[0]) + ex, r1, Math.max(a[2], b[2]) + ez],
      { cell: 2, color: BRONZE },
    );
  }
}

/** Frameless glass with a slim bronze cap. */
function balustrade(mesher: Mesher, floor: number, home: string | undefined, a: Vec3, b: Vec3): void {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  mesher.quad({ material: 'Glass', floor, home }, a, [dx, 0, dz], [0, 1.05, 0], { cell: 100 });
  const half = 0.025;
  mesher.box(
    { material: 'Bronze', floor, home },
    [Math.min(a[0], b[0]) - half, a[1] + 1.05, Math.min(a[2], b[2]) - half],
    [Math.max(a[0], b[0]) + half, a[1] + 1.09, Math.max(a[2], b[2]) + half],
    { cell: 2, color: BRONZE },
  );
}

/** The projecting bay: a deep bronze frame pushed past the slab edge. */
function oriel(mesher: Mesher, rng: Rng, home: HomeSlot, threshold: number): void {
  const { floor, id } = home;
  const [x0, x1] = orielSpan(home);
  const y = floorY(floor);
  const z0 = B.front;
  const z1 = B.front + B.orielDepth;
  const y0 = y - B.slab - 0.05;
  const y1 = y + B.floorHeight - B.slab + 0.02;
  const p = 0.11;
  const bronze: Tag = { material: 'Bronze', floor, home: id };
  const o = { cell: 0.8, color: BRONZE };
  mesher.box(bronze, [x0, y0, z0], [x1, y - 0.02, z1], o);
  mesher.box(bronze, [x0, y1 - p, z0], [x1, y1, z1], o);
  mesher.box(bronze, [x0, y - 0.02, z0], [x0 + p, y1 - p, z1], o);
  mesher.box(bronze, [x1 - p, y - 0.02, z0], [x1, y1 - p, z1], o);
  const face = z1 - 0.22;
  mesher.quad({ material: 'Glass', floor, home: id }, [x0 + p, y, face], [x1 - x0 - 2 * p, 0, 0], [0, y1 - p - y, 0], { cell: 100 });
  const mx = x0 + (x1 - x0) * (orielSlot(home) === 1 ? 0.64 : 0.36);
  mesher.box(bronze, [mx - 0.03, y, face - 0.06], [mx + 0.03, y1 - p, face + 0.05], o);

  // Lining, window seat and reading lamp.
  const inside: Tag = { material: 'Interior', floor, home: id };
  const lining = linear('#8a6a4a');
  const power = between(rng, 0.55, 1.25);
  const light = (q: Vec3) => {
    const r2 = (q[0] - (x0 + x1) / 2) ** 2 + (q[1] - (y1 - 0.7)) ** 2 + (q[2] - (z0 + 1.1)) ** 2;
    return 0.05 + power / (r2 * 1.7 + 0.4);
  };
  mesher.lamps.push({ floor, home: id, room: 'bay', at: [(x0 + x1) / 2, y1 - 0.7, z0 + 1.1], power: power / 1.7, threshold });
  const s = { color: lining, light, threshold, cell: 0.9 };
  const depth = face - z0;
  const h = y1 - p - y - 0.02;
  mesher.quad(inside, [x0 + p + 0.01, y + 0.01, face], [x1 - x0 - 2 * p - 0.02, 0, 0], [0, 0, -depth], s);
  mesher.quad(inside, [x0 + p + 0.01, y1 - p - 0.01, z0], [x1 - x0 - 2 * p - 0.02, 0, 0], [0, 0, depth], s);
  mesher.quad(inside, [x0 + p + 0.01, y, face], [0, 0, -depth], [0, h, 0], s);
  mesher.quad(inside, [x1 - p - 0.01, y, z0], [0, 0, depth], [0, h, 0], s);
  mesher.box(inside, [x0 + p + 0.02, y, face - 0.8], [x1 - p - 0.02, y + 0.42, face - 0.1], s);
  mesher.box(inside, [x0 + p + 0.1, y + 0.42, face - 0.78], [x1 - p - 0.1, y + 0.52, face - 0.12], { ...s, color: linear('#b9b0a0') });
  if (rng() > 0.45) {
    const cx = x0 + between(rng, 0.8, 2.2);
    mesher.box(inside, [cx, y1 - 1.1, z0 + 1.0], [cx + 0.26, y1 - 0.84, z0 + 1.26], { color: lining, light: () => 9, threshold, glow: true });
  }
}

function buildFloor(mesher: Mesher, rng: Rng, floor: number): void {
  slab(mesher, floor);
  const homes = homesOnFloor(floor);
  const [a, b] = floorExtent(floor);
  const y = floorY(floor);
  const clear = B.floorHeight - B.slab;
  const top = y + clear;
  const concrete: Tag = { material: 'Concrete', floor };
  const c = { color: CONCRETE };

  // End walls stop short of the front, leaving a glazed corner.
  for (const [x, left] of [[a, true], [b, false]] as const) {
    const x0 = left ? x - 0.15 : x - 0.15;
    const x1 = x0 + 0.3;
    mesher.box(concrete, [x0, y, B.rear], [x1, top, SLOT.from], c);
    mesher.box(concrete, [x0, y, SLOT.to], [x1, top, SIDE_WALL_END], c);
    const home = homes[left ? 0 : homes.length - 1].id;
    glazing(mesher, floor, home, [x, y, SLOT.to], [x, y, SLOT.from], clear, 2.4);
    glazing(mesher, floor, home, [x, y, B.front], [x, y, SIDE_WALL_END], clear, 2);
  }

  for (const home of homes) {
    const tag: Tag = { material: 'Interior', floor, home: home.id };
    const first = home.index === 0;
    const last = home.index === homes.length - 1;
    const [o0, o1] = orielSpan(home);
    const threshold = rng() > 0.2 ? between(rng, 0.1, 0.85) : 2;
    oriel(mesher, rng, home, threshold);

    // Party wall, carried out to divide the balconies.
    if (!last) mesher.box(concrete, [home.x1 - 0.12, y, B.rear], [home.x1 + 0.12, top, EDGE - 0.25], c);

    for (const [g0, g1] of gaps(home.x0 + (first ? 0 : 0.12), home.x1 - (last ? 0 : 0.12), [[o0, o1]])) {
      glazing(mesher, floor, home.id, [g0, y, B.front], [g1, y, B.front], clear);
      if (rng() > 0.35) {
        const w = Math.min(g1 - g0 - 0.2, between(rng, 0.5, 1.6));
        const from = rng() > 0.5 ? g0 + 0.1 : g1 - 0.1 - w;
        if (w > 0.35) curtain(mesher, rng, tag, from, from + w, y + 0.03, top - 0.03, B.front - 0.28, threshold);
      }
    }

    // Balcony edge, interrupted by the bay.
    const railZ = EDGE - 0.08;
    const r0 = home.x0 - (first ? WING + 0.07 : -0.12);
    const r1 = home.x1 + (last ? WING + 0.07 : -0.12);
    for (const [g0, g1] of gaps(r0, r1, [[o0, o1]])) balustrade(mesher, floor, home.id, [g0, y, railZ], [g1, y, railZ]);
    if (first && floor !== B.crownFrom) balustrade(mesher, floor, home.id, [r0, y, SIDE_WALL_END - 0.2], [r0, y, railZ]);
    if (last) balustrade(mesher, floor, home.id, [r1, y, railZ], [r1, y, SIDE_WALL_END - 0.2]);

    slats(mesher, rng, home, [o0, o1]);
    planting(mesher, rng, home, [o0, o1]);

    // Two rooms face the water; the bay always belongs to the living room.
    const slot = orielSlot(home);
    const bedroomLeft = slot === 2;
    const split = bedroomLeft ? home.x0 + 3.8 : home.x1 - 3.8 + (floor >= B.crownFrom ? 0.6 : 0);
    const base = { floor, home: home.id, y: y + 0.012, height: clear - 0.03, z0: 0.8, z1: B.front - 0.08 };
    const inset = 0.16;
    // Homes with an approved plan show it. Their old rooms are still worked out, off
    // to the side, so every other home keeps the same furniture, lamps and curtains.
    const planned = CORNER_BAY.homes.includes(home.id);
    const rooms = planned ? new Mesher() : mesher;
    const leftTo = first ? SIDE_WALL_END : undefined;
    const rightTo = last ? SIDE_WALL_END : undefined;
    room(rooms, rng, { ...base, x0: home.x0 + inset, x1: split - 0.06, leftTo, kind: bedroomLeft ? 'bedroom' : 'living' });
    room(rooms, rng, { ...base, x0: split + 0.06, x1: home.x1 - inset, rightTo, kind: bedroomLeft ? 'living' : 'bedroom' });
    const mid = (home.x0 + home.x1) / 2;
    const rear = { ...base, z0: B.rear + 0.2, z1: 0.65, rearWindows: true, kind: 'rear' as const };
    room(rooms, rng, { ...rear, x0: home.x0 + inset, x1: mid - 0.06, leftTo: first ? SLOT.from : undefined });
    room(rooms, rng, { ...rear, x0: mid + 0.06, x1: home.x1 - inset, rightTo: last ? SLOT.from : undefined });
    if (planned) showHome(mesher, CORNER_BAY, home, rooms.lamps);
  }

  rearWall(mesher, floor, a, b, y, clear);
}

/** A sliding bronze screen on one side of each balcony. */
function slats(mesher: Mesher, rng: Rng, home: HomeSlot, [o0, o1]: [number, number]): void {
  const y = floorY(home.floor);
  const top = y + B.floorHeight - B.slab;
  const width = 1.76;
  const right = home.x1 - o1 > o0 - home.x0;
  const room = right ? home.x1 - o1 : o0 - home.x0;
  if (room < width + 0.3) return;
  const start = right
    ? between(rng, o1 + 0.1, home.x1 - width - 0.2)
    : between(rng, home.x0 + 0.2, o0 - width - 0.1);
  const tag: Tag = { material: 'Bronze', floor: home.floor, home: home.id };
  for (let i = 0; i <= 16; i++) {
    const x = start + (i * width) / 16;
    mesher.box(tag, [x, y + 0.04, EDGE - 0.3], [x + 0.03, top - 0.04, EDGE - 0.16], { cell: 1.6, color: BRONZE, skip: ['+y', '-y'] });
  }
  for (const [r0, r1] of [[y, y + 0.04], [top - 0.04, top]]) {
    mesher.box(tag, [start - 0.03, r0, EDGE - 0.31], [start + width + 0.06, r1, EDGE - 0.15], { color: BRONZE });
  }
}

function planting(mesher: Mesher, rng: Rng, home: HomeSlot, [o0, o1]: [number, number]): void {
  if (rng() < 0.35) return;
  const y = floorY(home.floor);
  const left = o0 - home.x0 > home.x1 - o1;
  const a = left ? home.x0 + 0.3 : o1 + 0.15;
  const b = Math.min(a + between(rng, 1.2, 2.6), left ? o0 - 0.15 : home.x1 - 0.3);
  if (b - a < 0.8) return;
  planter(mesher, rng, { floor: home.floor, home: home.id }, [a, y, EDGE - 0.62], [b, y + 0.5, EDGE - 0.36], 0.7);
}

export function planter(
  mesher: Mesher,
  rng: Rng,
  scope: { floor?: number; home?: string },
  min: Vec3,
  max: Vec3,
  growth: number,
): void {
  mesher.box({ ...scope, material: 'Concrete' }, min, max, { color: linear('#8c8a84') });
  shrub(mesher, { ...scope, material: 'Foliage' }, rng, [min[0], max[1], min[2]], [max[0], max[1] + growth, max[2]], 26, GREEN);
}

function rearWall(mesher: Mesher, floor: number, a: number, b: number, y: number, clear: number): void {
  const tag: Tag = { material: 'Concrete', floor };
  const c = { color: CONCRETE };
  const top = y + clear;
  const bays = Math.round((b - a) / 2.2);
  const step = (b - a) / bays;
  for (let i = 0; i <= bays; i++) {
    const x = a + i * step;
    const x0 = Math.max(a + 0.15, x - 0.38);
    const x1 = Math.min(b - 0.15, x + 0.38);
    mesher.box(tag, [x0, y, B.rear - 0.15], [x1, top, B.rear + 0.15], c);
    if (i < bays) glazing(mesher, floor, undefined, [x + step - 0.38, y, B.rear], [x + 0.38, y, B.rear], clear, 3);
  }
  // Stair and lift core.
  mesher.box(tag, [0.5, y - B.slab, B.rear - 3.4], [8.5, top, B.rear - 0.15], c);
}

function buildGround(mesher: Mesher, rng: Rng): void {
  const floor = 0;
  const concrete: Tag = { material: 'Concrete', floor };
  const height = B.groundHeight - B.slab;
  const front = 5.2;
  // Blade columns carry the balcony line down to the quay.
  for (let i = 0; i <= 6; i++) {
    const x = -16.5 + i * 5.5;
    mesher.box(concrete, [x - 0.17, 0, 6.4], [x + 0.17, height, 8.7], { color: CONCRETE });
  }
  for (const x of [-16.5, 16.5]) mesher.box(concrete, [x - 0.17, 0, B.rear], [x + 0.17, height, front], { color: CONCRETE });
  mesher.box(concrete, [-16.4, 0, B.rear - 0.15], [16.4, height, B.rear + 0.15], { color: CONCRETE });
  mesher.box(concrete, [0.5, 0, B.rear - 3.4], [8.5, height, B.rear - 0.15], { color: CONCRETE });

  const door: [number, number] = [-1.6, 1.6];
  glazing(mesher, floor, undefined, [-16.33, 0, front], [door[0], 0, front], height, 2.4);
  glazing(mesher, floor, undefined, [door[1], 0, front], [16.33, 0, front], height, 2.4);
  // Entrance: a bronze portal, the bay motif brought to the ground.
  const bronze: Tag = { material: 'Bronze', floor };
  mesher.box(bronze, [door[0] - 0.12, 0, front - 0.3], [door[0], 3.5, 7.4], { color: BRONZE });
  mesher.box(bronze, [door[1], 0, front - 0.3], [door[1] + 0.12, 3.5, 7.4], { color: BRONZE });
  mesher.box(bronze, [door[0] - 0.12, 3.5, front - 0.3], [door[1] + 0.12, 3.64, 7.4], { color: BRONZE });
  mesher.quad({ material: 'Glass', floor }, [door[0], 3.64, front], [3.2, 0, 0], [0, height - 3.64, 0], { cell: 100 });
  glazing(mesher, floor, undefined, [door[0], 0, front], [door[1], 0, front], 3.5, 0.8);

  // Cedar lobby wall behind the glass.
  mesher.quad({ material: 'Timber', floor }, [-5, 0, -1.9], [10, 0, 0], [0, height, 0], {
    threshold: 0.02,
    light: (p) => 0.35 + 1.6 / ((p[1] - height + 0.6) ** 2 + (((p[0] + 60) % 2.5) - 1.25) ** 2 + 0.8),
  });
  room(mesher, rng, { floor, x0: -16.3, x1: -5.2, z0: -2, z1: front - 0.1, y: 0.012, height: height - 0.02, kind: 'lobby' });
  room(mesher, rng, { floor, x0: -5, x1: 5, z0: -2, z1: front - 0.1, y: 0.012, height: height - 0.02, kind: 'lobby' });
  room(mesher, rng, { floor, x0: 5.2, x1: 16.3, z0: -2, z1: front - 0.1, y: 0.012, height: height - 0.02, kind: 'lobby' });
}

function buildRoof(mesher: Mesher, rng: Rng): void {
  const floor = ROOF_LEVEL;
  slab(mesher, floor);
  const y = floorY(floor);
  const [a, b] = floorExtent(floor);
  const concrete: Tag = { material: 'Concrete', floor };
  const bronze: Tag = { material: 'Bronze', floor };
  const o = { color: CONCRETE };
  mesher.box(concrete, [a - 0.15, y, B.rear - 0.15], [b + 0.15, y + 0.5, B.rear + 0.15], o);
  mesher.box(concrete, [a - 0.15, y, B.rear + 0.15], [a + 0.15, y + 0.5, EDGE - 1.2], o);
  mesher.box(concrete, [b - 0.15, y, B.rear + 0.15], [b + 0.15, y + 0.5, EDGE - 1.2], o);
  mesher.box(concrete, [a - 0.15, y, EDGE - 1.2], [b + 0.15, y + 0.5, EDGE - 0.9], o);
  // Lift overrun and plant screen.
  mesher.box(concrete, [0.5, y - B.slab, B.rear - 3.4], [8.5, y + 2.6, B.rear - 0.15], o);
  for (let i = 0; i <= 60; i++) {
    const x = -1 + i * 0.22;
    mesher.box(bronze, [x, y, -4.2], [x + 0.05, y + 2.3, -4.0], { cell: 1.2, color: BRONZE });
  }

  // The roof of floor 10 becomes a terrace for the first home on floor 11.
  const terrace = B.crownFrom;
  const ty = floorY(terrace);
  const scope = { floor: terrace, home: homesOnFloor(terrace)[0].id };
  const tb: Tag = { ...scope, material: 'Bronze' };
  const left = -16.5 - WING;
  balustrade(mesher, terrace, scope.home, [left, ty, EDGE - 0.08], [-9, ty, EDGE - 0.08]);
  balustrade(mesher, terrace, scope.home, [left, ty, SIDE_WALL_END - 0.2], [left, ty, EDGE - 0.08]);
  balustrade(mesher, terrace, scope.home, [-16.5, ty, B.rear], [-16.5, ty, SIDE_WALL_END - 0.2]);
  balustrade(mesher, terrace, scope.home, [-7.9, ty, B.rear], [-16.5, ty, B.rear]);
  // Pergola.
  for (const x of [-15.6, -9.2]) for (const z of [0.4, 6.4]) {
    mesher.box(tb, [x - 0.06, ty, z - 0.06], [x + 0.06, ty + 2.7, z + 0.06], { color: BRONZE });
  }
  for (const z of [0.4, 6.4]) mesher.box(tb, [-15.8, ty + 2.7, z - 0.06], [-9, ty + 2.86, z + 0.06], { color: BRONZE });
  for (let i = 0; i <= 30; i++) {
    const x = -15.7 + i * 0.22;
    mesher.box(tb, [x, ty + 2.86, 0.1], [x + 0.04, ty + 3.0, 6.7], { color: BRONZE, cell: 2 });
  }
  planter(mesher, rng, scope, [-16.2, ty, -6.8], [-15.4, ty + 0.55, 5.6], 1.1);
  planter(mesher, rng, scope, [-14.8, ty, -7.1], [-8.6, ty + 0.55, -6.3], 1.2);
  planter(mesher, rng, scope, [-16.9, ty, EDGE - 0.75], [-10, ty + 0.5, EDGE - 0.35], 0.8);
}
