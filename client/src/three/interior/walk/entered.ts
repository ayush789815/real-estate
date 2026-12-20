import type { ApartmentPlan } from '@/data/apartments/plan';

/** How far into the next room someone has to be. Stops the name flickering on the line between two. */
const CROSSED = 0.2;

const isIn = (plan: ApartmentPlan, room: string, x: number, z: number, inset: number) =>
  plan.rooms
    .find((r) => r.id === room)!
    .area.some((a) => x > a[0] + inset && x < a[2] - inset && z > a[1] + inset && z < a[3] - inset);

/** The room someone has moved into, or null while they are still in `room` or between two. */
export function enteredRoom(plan: ApartmentPlan, room: string, x: number, z: number): string | null {
  if (isIn(plan, room, x, z, -0.01)) return null;
  return plan.rooms.find((r) => isIn(plan, r.id, x, z, CROSSED))?.id ?? null;
}

/** The room a point is in, or null in a doorway. */
export const roomAt = (plan: ApartmentPlan, x: number, z: number): string | null =>
  plan.rooms.find((r) => isIn(plan, r.id, x, z, 0))?.id ?? null;
