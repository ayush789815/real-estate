/** The shape of a home's floor plan. Metres, in the building's own coordinates. No runtime imports. */

/** x0, z0, x1, z1. X runs west to east, Z from the rear (north) to the harbour (south). */
export type Rect = readonly [x0: number, z0: number, x1: number, z1: number];

export interface Room {
  id: string;
  name: string;
  /** An L-shaped room is several rectangles. */
  area: readonly Rect[];
  outside?: boolean;
}

/** A gap in a wall that people walk through. */
export interface Doorway {
  id: string;
  rooms: readonly [string, string];
  gap: Rect;
  kind: 'hinged' | 'pocket' | 'sliding' | 'open';
  /** Which end of the gap a pocket door slides into. */
  pocket?: 'west' | 'east';
}

export interface Item {
  /** `Item_` and this is the object's name in Blender. */
  id: string;
  room: string;
  name: string;
  area: Rect;
  /** Can be walked over or under, like a shower floor. */
  walkable?: boolean;
}

/** Where someone stands to see a room, and the point they look at. */
export interface Viewpoint {
  room: string;
  from: readonly [x: number, z: number];
  to: readonly [x: number, z: number];
}

export interface ApartmentPlan {
  id: string;
  revision: string;
  /** Who accepted this layout, or null while it is only proposed. */
  acceptedBy: 'client' | 'architect' | null;
  /** The home the room models are built in. Others reuse them at their own height. */
  modelledIn: string;
  /** Homes whose windows, bay and entrance match this plan exactly. */
  homes: readonly string[];
  rooms: readonly Room[];
  /** Inner walls, and the outer walls' solid parts. Doorways are cut out of them. */
  walls: readonly Rect[];
  glass: readonly Rect[];
  railings: readonly Rect[];
  doorways: readonly Doorway[];
  items: readonly Item[];
  views: readonly Viewpoint[];
}

export const sizeOf = ([x0, z0, x1, z1]: Rect): number => (x1 - x0) * (z1 - z0);
export const roomSize = (room: Room): number => room.area.reduce((sum, r) => sum + sizeOf(r), 0);
export const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

const SLIVER = 1e-6;

/** [a, b] without the stretches in `holes`. */
export function remains(a: number, b: number, holes: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = [];
  let at = a;
  for (const [h0, h1] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (h0 > at + SLIVER) out.push([at, Math.min(h0, b)]);
    at = Math.max(at, h1);
  }
  if (b > at + SLIVER) out.push([at, b]);
  return out.filter(([p, q]) => q - p > SLIVER);
}
