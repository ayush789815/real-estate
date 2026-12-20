import type { Home } from '../homes.ts';
import { CORNER_BAY } from './cornerBay.ts';
import type { ApartmentPlan } from './plan.ts';
import { stopIn } from './tour.ts';

/** Where someone is standing inside a home. */
export interface Stay {
  home: Home;
  plan: ApartmentPlan;
  /** A room's id on the plan. */
  room: string;
  /** On the guided tour, at the stop in this room. Otherwise free to walk. */
  tour: boolean;
}

const PLANS: readonly ApartmentPlan[] = [CORNER_BAY];
/** The room people arrive in. */
export const FIRST_ROOM = 'Foyer';

export const planOf = (home: Home): ApartmentPlan | undefined => PLANS.find((p) => p.homes.includes(home.id));

/** `MasterBath` is `master-bath` in an address. */
export const roomSlug = (room: string): string => room.replace(/(?<=[a-z])(?=[A-Z])/g, '-').toLowerCase();

/** Reads the end of /homes/0603/inside/… or /homes/0603/tour/… Null when the home has no plan, or the room or stop doesn't exist. */
export function parseStay(home: Home, segment?: string, tour = false): Stay | null {
  const plan = planOf(home);
  const room = plan?.rooms.find((r) => roomSlug(r.id) === (segment ?? roomSlug(FIRST_ROOM)));
  return plan && room && (!tour || stopIn(plan, room.id)) ? { home, plan, room: room.id, tour } : null;
}

const path = (mode: string) => (home: string, room: string = FIRST_ROOM): string =>
  `/homes/${home}/${mode}${room === FIRST_ROOM ? '' : `/${roomSlug(room)}`}`;
export const insidePath = path('inside');
export const tourPath = path('tour');

/** The room in view. On the tour the camera can be on its way, while the address still says where it last stopped. */
export const roomInView = (stay: Stay, shown: Stay | null, covered: boolean): string =>
  stay.tour && shown?.tour && shown.home === stay.home && !covered ? shown.room : stay.room;

export const roomName = ({ plan, room }: Stay): string => plan.rooms.find((r) => r.id === room)!.name;
