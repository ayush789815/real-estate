import { CORNER_BAY } from './cornerBay.ts';
import type { ApartmentPlan } from './plan.ts';
import { roomsApart } from './roomFiles.ts';

/** A place where the guided tour waits, and what it says there. */
export interface Stop {
  /** A room's id on the plan. Each room has one stop at most. */
  room: string;
  /** Where the camera stands and the point it looks at. `View_<room>_Tour` in the model takes over. */
  from: readonly [x: number, z: number];
  to: readonly [x: number, z: number];
  /** Degrees to look down by, for what stands low in the room. */
  down?: number;
  /** Only what the floor plan shows. Materials and appliances wait for the interior design. */
  text: string;
  /** The way here leads past rooms already seen, so the view dissolves instead. */
  dissolve?: boolean;
}

const CORNER_BAY_TOUR: readonly Stop[] = [
  {
    room: 'Foyer',
    from: [6.7, -6.4],
    to: [6.9, 7.4],
    text: 'From the front door you see straight through the home to the harbour. Cupboards for coats and storage line one side.',
  },
  {
    room: 'Living',
    from: [8.45, 3.5],
    to: [11.6, 8],
    text: 'The bay steps out of the building towards the water, with a window seat across its full width. The sofa faces the television wall.',
  },
  {
    room: 'Dining',
    from: [6.3, 3.45],
    to: [7.35, 7.4],
    down: 9,
    text: 'The table seats six, between the kitchen and the living balcony. Glazed doors slide open beside it.',
  },
  {
    room: 'Kitchen',
    from: [8.15, 2.95],
    to: [11.2, 0.9],
    down: 12,
    text: 'The island holds the sink and dishwasher, with four stools on the living room side. The hob, ovens and refrigerator stand along the wall behind it.',
  },
  {
    room: 'Master',
    from: [13.4, 2.4],
    to: [15.2, 6.6],
    down: 8,
    text: 'Glass meets at the corner here, facing east and south over the harbour. The dressing room lies between this bedroom and the hall.',
  },
  {
    room: 'MasterBath',
    from: [14.5, -0.75],
    to: [15.6, -2.9],
    down: 18,
    text: 'A freestanding bath sits under the east window. The walk-in shower and two basins are across from it.',
  },
  {
    room: 'Bedroom2',
    from: [13.1, -4],
    to: [15.4, -6.2],
    down: 12,
    text: 'A queen bed, a desk by the window and wardrobes along one wall. The windows look out to the trees behind the building.',
  },
  {
    room: 'Bedroom3',
    from: [9.2, -4],
    to: [11.2, -6.2],
    down: 12,
    text: 'The smallest of the three bedrooms still has space for a double bed, a desk and a wardrobe. The common bathroom is just across the hall.',
  },
  {
    room: 'Balcony',
    from: [8.5, 8.1],
    to: [8.7, 20],
    text: 'The living balcony looks south across the harbour. There is room for two lounge chairs, a table and a planter.',
    dissolve: true,
  },
];

const TOURS: Record<string, readonly Stop[]> = { [CORNER_BAY.id]: CORNER_BAY_TOUR };

export const tourOf = (plan: ApartmentPlan): readonly Stop[] => TOURS[plan.id] ?? [];
export const stopIn = (plan: ApartmentPlan, room: string): Stop | undefined => tourOf(plan).find((s) => s.room === room);

/** The stops before and after one, or undefined at either end. */
export function around(plan: ApartmentPlan, room: string): { index: number; before?: Stop; after?: Stop } {
  const stops = tourOf(plan);
  const index = stops.findIndex((s) => s.room === room);
  return { index, before: stops[index - 1], after: index < 0 ? undefined : stops[index + 1] };
}

/** Where to join the tour for someone standing in `room`: that stop, or the nearest by the number of doors. */
export function stopNear(plan: ApartmentPlan, room: string): Stop {
  const apart = roomsApart(plan, room);
  return tourOf(plan).reduce((best, stop) => (apart(stop.room) < apart(best.room) ? stop : best));
}

/** Time to read the text at an easy 200 words a minute, and then to look around. */
export const secondsAt = (stop: Stop): number => 4 + stop.text.split(' ').length * 0.3;
