import type { ApartmentPlan, Rect } from '../../src/data/apartments/plan.ts';

/** An upright rectangle facing (nx, nz), seen from inside `room`. */
export interface Face {
  room: string;
  from: [x: number, z: number];
  to: [x: number, z: number];
  facing: [nx: number, nz: number];
  /** Over a door, rather than down to the floor. */
  lintel: boolean;
}

const SAME = 1e-6;
const same = (a: number, b: number) => Math.abs(a - b) < SAME;

/** [a, b] without the stretches in `holes`. */
export function remains(a: number, b: number, holes: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = [];
  let at = a;
  for (const [h0, h1] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (h0 > at + SAME) out.push([at, Math.min(h0, b)]);
    at = Math.max(at, h1);
  }
  if (b > at + SAME) out.push([at, b]);
  return out.filter(([p, q]) => q - p > SAME);
}

interface Side {
  /** 0 for a side that runs along X, 1 along Z. */
  along: 0 | 1;
  at: number;
  span: [number, number];
  facing: [number, number];
}

const sides = ([x0, z0, x1, z1]: Rect): Side[] => [
  { along: 1, at: x0, span: [z0, z1], facing: [-1, 0] },
  { along: 1, at: x1, span: [z0, z1], facing: [1, 0] },
  { along: 0, at: z0, span: [x0, x1], facing: [0, -1] },
  { along: 0, at: z1, span: [x0, x1], facing: [0, 1] },
];

/** The part of a room's edge that lies along a wall's side, if the room is in front of it. */
function shared(side: Side, room: Rect): [number, number] | null {
  const [x0, z0, x1, z1] = room;
  const edge = side.along ? (side.facing[0] > 0 ? x0 : x1) : side.facing[1] > 0 ? z0 : z1;
  if (!same(edge, side.at)) return null;
  const [a, b] = side.along ? [z0, z1] : [x0, x1];
  const from = Math.max(a, side.span[0]);
  const to = Math.min(b, side.span[1]);
  return to - from > SAME ? [from, to] : null;
}

const face = (room: string, side: Side, [a, b]: [number, number], lintel: boolean): Face =>
  side.along
    ? { room, from: [side.at, a], to: [side.at, b], facing: side.facing as Face['facing'], lintel }
    : { room, from: [a, side.at], to: [b, side.at], facing: side.facing as Face['facing'], lintel };

/** Every wall surface that can be seen from indoors, cut around the doorways. */
export function wallFaces(plan: ApartmentPlan): Face[] {
  const faces: Face[] = [];
  for (const wall of plan.walls) {
    for (const side of sides(wall)) {
      const doors = plan.doorways
        .filter(({ gap }) => {
          const [a0, a1, at0, at1] = side.along ? [gap[1], gap[3], gap[0], gap[2]] : [gap[0], gap[2], gap[1], gap[3]];
          return at1 - at0 > SAME && at0 < side.at + SAME && at1 > side.at - SAME && a1 > side.span[0] && a0 < side.span[1];
        })
        .map((d) => ({ ...d, hole: (side.along ? [d.gap[1], d.gap[3]] : [d.gap[0], d.gap[2]]) as [number, number] }));
      for (const room of plan.rooms.filter((r) => !r.outside)) {
        for (const area of room.area) {
          const span = shared(side, area);
          if (!span) continue;
          for (const part of remains(...span, doors.map((d) => d.hole))) faces.push(face(room.id, side, part, false));
          for (const { hole, kind } of doors) {
            const over: [number, number] = [Math.max(hole[0], span[0]), Math.min(hole[1], span[1])];
            if (kind !== 'open' && over[1] - over[0] > SAME) faces.push(face(room.id, side, over, true));
          }
        }
      }
    }
  }
  return faces;
}

export interface Window {
  room: string;
  /** The pane, from the room's edge to the far side of the glass. */
  reveal: Rect;
  along: 0 | 1;
  /** Where the glass stands, and the stretches of it that aren't doors. */
  at: number;
  panes: [number, number][];
  /** Whether a wall closes the reveal at its low and high end. */
  jambs: [boolean, boolean];
}

/** Windows as seen from each room. The plan draws glass a little way outside the room's edge. */
export function windows(plan: ApartmentPlan): Window[] {
  const out: Window[] = [];
  for (const glass of plan.glass) {
    const [x0, z0, x1, z1] = glass;
    const along: 0 | 1 = x1 - x0 > z1 - z0 ? 0 : 1;
    const at = along ? (x0 + x1) / 2 : (z0 + z1) / 2;
    const [a, b] = along ? [z0, z1] : [x0, x1];
    for (const room of plan.rooms.filter((r) => !r.outside)) {
      for (const r of room.area) {
        const [r0, r1, near, far] = along ? [r[1], r[3], r[0], r[2]] : [r[0], r[2], r[1], r[3]];
        const edge = Math.abs(near - at) < Math.abs(far - at) ? near : far;
        // Corner glass runs past the room's edge to meet its neighbour.
        const from = Math.max(a, r0 - 0.2);
        const to = Math.min(b, r1 + 0.2);
        if (Math.abs(edge - at) > 0.2 || Math.min(b, r1) - Math.max(a, r0) < SAME) continue;
        const low = Math.max(from, same(a, from) ? a : r0);
        const high = Math.min(to, same(b, to) ? b : r1);
        const outer = edge < at ? (along ? x1 : z1) : along ? x0 : z0;
        const [e0, e1] = [Math.min(edge, outer), Math.max(edge, outer)];
        const reveal: Rect = along ? [e0, low, e1, high] : [low, e0, high, e1];
        const doors = plan.doorways
          .filter((d) => d.kind === 'sliding' && (along ? d.gap[0] < at && d.gap[2] > at : d.gap[1] < at && d.gap[3] > at))
          .map((d) => (along ? [d.gap[1], d.gap[3]] : [d.gap[0], d.gap[2]]) as [number, number]);
        const touches = (v: number) =>
          plan.walls.some((w) => (along ? w[0] < at && w[2] > at && (same(w[1], v) || same(w[3], v)) : w[1] < at && w[3] > at && (same(w[0], v) || same(w[2], v))));
        out.push({ room: room.id, reveal, along, at, panes: remains(low, high, doors), jambs: [touches(low), touches(high)] });
      }
    }
  }
  return out;
}
