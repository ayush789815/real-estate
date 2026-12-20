import type { Home } from '../homes.ts';
import { CORNER_BAY } from './cornerBay.ts';
import type { ApartmentPlan } from './plan.ts';

/** Where someone is standing inside a home. */
export interface Stay {
  home: Home;
  plan: ApartmentPlan;
  /** A room's id on the plan. */
  room: string;
}

const PLANS: readonly ApartmentPlan[] = [CORNER_BAY];
/** The room people arrive in. */
export const FIRST_ROOM = 'Foyer';

export const planOf = (home: Home): ApartmentPlan | undefined => PLANS.find((p) => p.homes.includes(home.id));

/** `MasterBath` is `master-bath` in an address. */
export const roomSlug = (room: string): string => room.replace(/(?<=[a-z])(?=[A-Z])/g, '-').toLowerCase();

/** Reads the end of /homes/0603/inside/… Null when the home has no plan or the room doesn't exist. */
export function parseStay(home: Home, segment?: string): Stay | null {
  const plan = planOf(home);
  const room = plan?.rooms.find((r) => roomSlug(r.id) === (segment ?? roomSlug(FIRST_ROOM)));
  return plan && room ? { home, plan, room: room.id } : null;
}

export const insidePath = (home: string, room: string = FIRST_ROOM): string =>
  `/homes/${home}/inside${room === FIRST_ROOM ? '' : `/${roomSlug(room)}`}`;

export const roomName = ({ plan, room }: Stay): string => plan.rooms.find((r) => r.id === room)!.name;
