import type { ApartmentPlan, Rect } from '../../../data/apartments/plan.ts';
import { solids } from '../../../data/apartments/solids.ts';

/** A straight edge that stops people, seen from above. */
export type Edge = readonly [x0: number, z0: number, x1: number, z1: number];

/** Where a visitor may stand. */
export interface Ground {
  /** Rooms and doorways. Nobody leaves these, whatever the model's limits say. */
  floor: readonly Rect[];
  /** The edges that matter around a point: all those within `REACH` of it. */
  around: (x: number, z: number) => readonly Edge[];
}

/** Half a person's width, in metres. */
export const BODY = 0.25;
/** Short enough that nobody can be on one side of an edge and then on the other. */
const STRIDE = 0.08;
const TOLERANCE = 1e-4;
/** No question about a point looks further than this. */
export const REACH = 0.65;
const SQUARE = 0.5;

export const rectEdges = ([x0, z0, x1, z1]: Rect): Edge[] => [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]];

export const planEdges = (plan: ApartmentPlan): Edge[] => solids(plan).flatMap((s) => rectEdges(s.area));

export const planFloor = (plan: ApartmentPlan): Rect[] => [
  ...plan.rooms.flatMap((r) => r.area),
  ...plan.doorways.filter((d) => !d.rooms.includes('Outside')).map((d) => d.gap),
];

/** Squared distance to an edge, with the nearest point on it left in `near`. */
const near = { x: 0, z: 0 };
function toEdge(x: number, z: number, [x0, z0, x1, z1]: Edge): number {
  const [ux, uz] = [x1 - x0, z1 - z0];
  const length = ux * ux + uz * uz;
  const t = length > 0 ? Math.min(1, Math.max(0, ((x - x0) * ux + (z - z0) * uz) / length)) : 0;
  near.x = x0 + ux * t;
  near.z = z0 + uz * t;
  return (x - near.x) ** 2 + (z - near.z) ** 2;
}

/** Joins edges that continue or repeat each other. Models are cut into far more pieces than their outline needs. */
function merge(edges: readonly Edge[]): Edge[] {
  const lines = new Map<string, { ux: number; uz: number; offset: number; spans: [number, number][] }>();
  for (const [x0, z0, x1, z1] of edges) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    if (length < 1e-5) continue;
    const sign = x1 - x0 > 1e-6 || (Math.abs(x1 - x0) <= 1e-6 && z1 > z0) ? 1 : -1;
    const [ux, uz] = [(sign * (x1 - x0)) / length, (sign * (z1 - z0)) / length];
    const offset = x0 * uz - z0 * ux;
    const key = `${Math.round(ux * 500)}/${Math.round(uz * 500)}/${Math.round(offset * 1000)}`;
    const line = lines.get(key) ?? { ux, uz, offset, spans: [] };
    lines.set(key, line);
    const [a, b] = [x0 * ux + z0 * uz, x1 * ux + z1 * uz];
    line.spans.push([Math.min(a, b), Math.max(a, b)]);
  }
  const out: Edge[] = [];
  for (const { ux, uz, offset, spans } of lines.values()) {
    const put = ([a, b]: [number, number]) => out.push([a * ux + offset * uz, a * uz - offset * ux, b * ux + offset * uz, b * uz - offset * ux]);
    spans.sort((p, q) => p[0] - q[0]);
    let current = spans[0];
    for (const span of spans) {
      if (span[0] <= current[1] + 1e-3) current = [current[0], Math.max(current[1], span[1])];
      else {
        put(current);
        current = span;
      }
    }
    put(current);
  }
  return out;
}

export function makeGround(edges: readonly Edge[], floor: readonly Rect[]): Ground {
  const squares = new Map<number, Edge[]>();
  const key = (i: number, j: number) => i * 4096 + j;
  for (const edge of merge(edges)) {
    const [i0, i1] = [Math.min(edge[0], edge[2]) - REACH, Math.max(edge[0], edge[2]) + REACH].map((v) => Math.floor(v / SQUARE));
    const [j0, j1] = [Math.min(edge[1], edge[3]) - REACH, Math.max(edge[1], edge[3]) + REACH].map((v) => Math.floor(v / SQUARE));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const list = squares.get(key(i, j));
        if (list) list.push(edge);
        else squares.set(key(i, j), [edge]);
      }
    }
  }
  return { floor, around: (x, z) => squares.get(key(Math.floor(x / SQUARE), Math.floor(z / SQUARE))) ?? [] };
}

export const onFloor = (floor: readonly Rect[], x: number, z: number) =>
  floor.some((r) => x >= r[0] - TOLERANCE && x <= r[2] + TOLERANCE && z >= r[1] - TOLERANCE && z <= r[3] + TOLERANCE);

/** Whether someone can stand here with `margin` metres free all around. */
export function isClear(ground: Ground, x: number, z: number, margin = BODY - TOLERANCE): boolean {
  if (!onFloor(ground.floor, x, z)) return false;
  const limit = margin * margin;
  for (const edge of ground.around(x, z)) if (toEdge(x, z, edge) < limit) return false;
  return true;
}

/** Metres to the nearest thing and the point where it is nearest, or null with nothing within `REACH`. */
export function nearest(ground: Ground, x: number, z: number): { distance: number; x: number; z: number } | null {
  let least = REACH * REACH;
  let found: { distance: number; x: number; z: number } | null = null;
  for (const edge of ground.around(x, z)) {
    const d = toEdge(x, z, edge);
    if (d >= least) continue;
    least = d;
    found = { distance: Math.sqrt(d), x: near.x, z: near.z };
  }
  return found;
}

/** Pushes a person out of whatever they touch. Null if there is no room for them here. */
function settle(ground: Ground, x: number, z: number): [number, number] | null {
  for (let i = 0; i < 6; i++) {
    let least = BODY * BODY;
    let [px, pz] = [0, 0];
    for (const edge of ground.around(x, z)) {
      const d = toEdge(x, z, edge);
      if (d >= least) continue;
      least = d;
      px = near.x;
      pz = near.z;
    }
    if (least >= (BODY - TOLERANCE / 2) ** 2) return onFloor(ground.floor, x, z) ? [x, z] : null;
    const distance = Math.sqrt(least);
    if (distance < 1e-6) return null;
    x = px + ((x - px) / distance) * BODY;
    z = pz + ((z - pz) / distance) * BODY;
  }
  return null;
}

/**
 * Moves someone who is standing clear by (dx, dz), sliding along whatever is in
 * the way. The result is always clear too, however far they wanted to go.
 */
export function walk(ground: Ground, x: number, z: number, dx: number, dz: number): [number, number] {
  const length = Math.hypot(dx, dz);
  if (!(length > 0) || length > 100) return [x, z];
  const strides = Math.ceil(length / STRIDE);
  for (let i = 0; i < strides; i++) {
    const next = settle(ground, x + dx / strides, z + dz / strides);
    if (!next) break;
    [x, z] = next;
  }
  return [x, z];
}

/** The clear spot nearest to one that may be too close to something. */
export function nearestClear(ground: Ground, x: number, z: number): [number, number] {
  for (let r = 0; r < 1.5; r += 0.05) {
    const points = Math.max(1, Math.round(r / 0.01));
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      if (isClear(ground, px, pz)) return [px, pz];
    }
  }
  return [x, z];
}
