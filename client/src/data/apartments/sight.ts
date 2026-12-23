import type { ApartmentPlan, Rect } from './plan.ts';
import { OUTSIDE, ONE_SPACE } from './roomFiles.ts';

/** What can be seen from somewhere in a home. */
export interface Sight {
  rooms: ReadonlySet<string>;
  /** Some window shows the world outside. */
  outside: boolean;
}

/** A gap to look through. Without `gap`, nothing at all stands between the two. */
interface Opening {
  rooms: readonly [string, string];
  gap?: Rect;
}

type Span = readonly [from: number, to: number];

const TURN = Math.PI * 2;
/** Added around every opening and to the sides of the view: showing too much costs little, showing too little is a hole. */
const SLACK = { metres: 0.06, radians: 0.06 };
/** Glass belongs to the rooms this close to it. */
const BESIDE = 0.25;
/** Standing this close to a room, in a doorway for one, counts as being in it. */
const THRESHOLD = 0.35;

const grow = ([x0, z0, x1, z1]: Rect, by: number): Rect => [x0 - by, z0 - by, x1 + by, z1 + by];
/** Whether two areas lie along each other, and don't just meet at a corner. */
const along = (a: Rect, b: Rect) => {
  const [x, z] = [Math.min(a[2], b[2]) - Math.max(a[0], b[0]), Math.min(a[3], b[3]) - Math.max(a[1], b[1])];
  return Math.min(x, z) > 0 && Math.max(x, z) > BESIDE * 1.5;
};
const holds = (r: Rect, x: number, z: number) => x > r[0] && x < r[2] && z > r[1] && z < r[3];

const known = new WeakMap<ApartmentPlan, Opening[]>();

/** Doors stand open in the show home, so every doorway but the front door is an opening. */
function openings(plan: ApartmentPlan): Opening[] {
  const before = known.get(plan);
  if (before) return before;
  const beside = (pane: Rect) => plan.rooms.filter((r) => r.area.some((a) => along(grow(a, BESIDE), pane)));
  const made: Opening[] = [
    ...plan.doorways.filter((d) => !d.rooms.includes(OUTSIDE)).map((d) => ({ rooms: d.rooms, gap: d.gap })),
    ...ONE_SPACE.map((rooms) => ({ rooms })),
    ...plan.glass.flatMap((gap): Opening[] => {
      const rooms = beside(gap);
      return rooms.flatMap((a, i) => [{ rooms: [a.id, OUTSIDE], gap }, ...rooms.slice(i + 1).map((b): Opening => ({ rooms: [a.id, b.id], gap }))]);
    }),
  ];
  known.set(plan, made);
  return made;
}

/** The directions a gap takes up. Null for someone standing in it, who sees all round. */
function spanOf(gap: Rect, x: number, z: number): Span | null {
  const [x0, z0, x1, z1] = grow(gap, SLACK.metres);
  if (holds([x0, z0, x1, z1], x, z)) return null;
  const middle = Math.atan2(x - (x0 + x1) / 2, z - (z0 + z1) / 2);
  let [from, to] = [0, 0];
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const off = Math.atan2(x - cx, z - cz) - middle;
    const near = Math.atan2(Math.sin(off), Math.cos(off));
    [from, to] = [Math.min(from, near), Math.max(to, near)];
  }
  return [middle + from, middle + to];
}

/** Where two spans meet. Angles go round, so that can be in two places. */
function meet([a0, a1]: Span, [b0, b1]: Span): Span[] {
  const out: Span[] = [];
  for (const turn of [-2, -1, 0, 1, 2]) {
    const [from, to] = [Math.max(a0, b0 + turn * TURN), Math.min(a1, b1 + turn * TURN)];
    if (from < to) out.push([from, to]);
  }
  return out;
}

/**
 * What can be seen on the plan from (x, z), looking along `yaw` with `half` the
 * width of the view to each side. Follows the view from opening to opening, each
 * one narrowing it. May include a room too many, never one too few. Null when
 * the point isn't in any room, and then nothing should be left out.
 */
export function sightFrom(plan: ApartmentPlan, x: number, z: number, yaw: number, half: number): Sight | null {
  const here = plan.rooms.filter((r) => r.area.some((a) => holds(grow(a, THRESHOLD), x, z)));
  if (!here.length) return null;
  const rooms = new Set<string>();
  let outside = false;
  const links = openings(plan);
  const visit = (room: string, span: Span, way: readonly string[]) => {
    rooms.add(room);
    if (plan.rooms.find((r) => r.id === room)?.outside) outside = true;
    for (const link of links) {
      if (!link.rooms.includes(room)) continue;
      const next = link.rooms[0] === room ? link.rooms[1] : link.rooms[0];
      if (way.includes(next)) continue;
      const gap = link.gap ? spanOf(link.gap, x, z) : null;
      for (const seen of gap ? meet(span, gap) : [span]) {
        if (next === OUTSIDE) outside = true;
        else visit(next, seen, [...way, next]);
      }
    }
  };
  const reach = Math.min(Math.PI, half + SLACK.radians);
  for (const { id } of here) visit(id, [yaw - reach, yaw + reach], [id]);
  return { rooms, outside };
}

/** Half the width of a view on the plan. Looking up or down, the corners of the picture reach further round. */
export function halfWidth(fov: number, aspect: number, pitch: number): number {
  const up = Math.tan(fov / 2);
  return Math.atan2(up * aspect, Math.cos(pitch) - up * Math.sin(Math.abs(pitch)));
}
