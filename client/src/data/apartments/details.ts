import { roomSize, type ApartmentPlan, type Rect } from './plan.ts';

/** What a visitor can read about one thing in a home. */
export interface Detail {
  /** The item's id on the plan, or a name of its own for a window or a balcony. */
  id: string;
  room: string;
  name: string;
  /** Only what the floor plan shows. */
  text: string;
  /** Invented until the interior design is approved, and marked as such on screen. */
  finish?: string;
  /** Where something that isn't furniture on the plan is, with its lowest and highest point above the floor. */
  at?: { area: Rect; low: number; high: number };
  /** About what lies outside, so it says how high up the home is. */
  outlook?: string;
}

const CORNER_BAY_DETAILS: readonly Detail[] = [
  { id: 'Foyer_Coats', room: 'Foyer', name: 'Coat cupboard', text: 'The first cupboard inside the front door, for coats and shoes.', finish: 'Flush oak doors with a hidden light inside.' },
  { id: 'Foyer_Storage', room: 'Foyer', name: 'Storage cupboard', text: 'Closed storage beside the coat cupboard, reached from the foyer.', finish: 'Flush oak doors, to match the coat cupboard.' },
  { id: 'Foyer_Console', room: 'Foyer', name: 'Console and mirror', text: 'A narrow console against the wall, clear of the way through to the living space.', finish: 'Honed travertine console, brushed brass mirror frame.' },

  { id: 'Living_Sofa', room: 'Living', name: 'Sofa', text: 'Faces the television wall. The bay window is to one side, and you can walk round both ends.', finish: 'Ivory bouclé on a low oak base.' },
  { id: 'Living_Armchair', room: 'Living', name: 'Armchair', text: 'Turned towards the sofa and the coffee table, with its back to the kitchen.', finish: 'Taupe wool with brushed brass feet.' },
  { id: 'Living_CoffeeTable', room: 'Living', name: 'Coffee table', text: 'Within reach of the sofa and the armchair.', finish: 'White marble top on a walnut base.' },
  { id: 'Living_Television', room: 'Living', name: 'Television wall', text: 'A shallow wall unit along the wall shared with the master bedroom, with the screen opposite the sofa.', finish: 'Oak panels, closed storage below, hidden warm light behind.' },
  { id: 'Living_BaySeat', room: 'Living', name: 'Bay window seat', text: 'Runs across the full width of the bay, against the glass.', finish: 'Oak base with a linen seat cushion.' },
  { id: 'Living_Windows', room: 'Living', name: 'Bay window', text: 'The bay stands out from the building, so the glass here is closer to the water than anywhere else in the home.', at: { area: [9.46, 10.03, 12.54, 10.13], low: 0.5, high: 3 }, outlook: 'South, across the harbour' },

  { id: 'Dining_Table', room: 'Dining', name: 'Dining table', text: 'Seats six, between the kitchen and the living balcony.', finish: 'Oak top on brushed brass legs, chairs in beige wool.' },

  { id: 'Kitchen_Island', room: 'Kitchen', name: 'Kitchen island', text: 'Holds the sink and the dishwasher. Four stools stand on the living room side.', finish: 'White marble with grey and taupe veins, folded down over both ends.' },
  { id: 'Kitchen_Hob', room: 'Kitchen', name: 'Hob and worktop', text: 'The hob is set in the worktop along the rear wall, straight across from the sink.', finish: 'White marble worktop and splashback, oak cabinets, warm light under the wall units.' },
  { id: 'Kitchen_Ovens', room: 'Kitchen', name: 'Oven and microwave', text: 'Built in together, between the refrigerator and the worktop.', finish: 'Black glass and steel. The models are not chosen yet.' },
  { id: 'Kitchen_Refrigerator', room: 'Kitchen', name: 'Refrigerator', text: 'At the foyer end of the kitchen, so shopping has a short way to go.', finish: 'Built in behind oak doors. The model is not chosen yet.' },

  { id: 'Master_Bed', room: 'Master', name: 'King bed', text: 'Looks east through the full-height glass. There is a bedside table on each side.', finish: 'Upholstered headboard with vertical channels, linen bedding, wool throw.' },
  { id: 'Master_Armchair', room: 'Master', name: 'Armchair', text: 'Stands in the glazed corner, where the south and east windows meet.', finish: 'Ivory bouclé.' },
  { id: 'Master_Windows', room: 'Master', name: 'Corner windows', text: 'Glass on two sides, with a sliding door to the bedroom’s own balcony.', at: { area: [16.45, 3.5, 16.55, 7.5], low: 0.2, high: 3 }, outlook: 'South and east' },

  { id: 'Dressing_Wardrobe', room: 'Dressing', name: 'Wardrobe', text: 'Stands along the wall between the dressing room and the bedroom.', finish: 'Oak doors from floor to ceiling, with drawers, two hanging heights and hidden light inside.' },
  { id: 'Dressing_Table', room: 'Dressing', name: 'Dressing table', text: 'Across from the wardrobe, beside the door to the master bathroom.', finish: 'Walnut top, brass-framed mirror.' },

  { id: 'MasterBath_Bath', room: 'MasterBath', name: 'Freestanding bath', text: 'Stands lengthwise under the east window.', finish: 'Matt white stone resin, brushed brass floor tap.' },
  { id: 'MasterBath_Shower', room: 'MasterBath', name: 'Walk-in shower', text: 'Level with the floor, so there is no step.', finish: 'Travertine walls and floor, clear glass screen, brushed brass fittings.' },
  { id: 'MasterBath_Vanity', room: 'MasterBath', name: 'Double vanity', text: 'Two basins side by side, between the shower and the door.', finish: 'One wide mirror, travertine top, oak drawers, brushed brass taps.' },
  { id: 'MasterBath_Toilet', room: 'MasterBath', name: 'Toilet', text: 'Beside the door, against the same wall.', finish: 'Wall-hung white ceramic, brushed brass flush plate.' },

  { id: 'Bedroom2_Bed', room: 'Bedroom2', name: 'Queen bed', text: 'Its head is against the east wall. There is a bedside table on each side.', finish: 'Low oak headboard, linen bedding.' },
  { id: 'Bedroom2_Wardrobe', room: 'Bedroom2', name: 'Wardrobe', text: 'Along the wall opposite the bed.', finish: 'Oak doors with hidden handles.' },
  { id: 'Bedroom2_Desk', room: 'Bedroom2', name: 'Desk', text: 'Placed under the window for daylight.', finish: 'Oak top, brushed brass lamp.' },

  { id: 'Bedroom3_Bed', room: 'Bedroom3', name: 'Double bed', text: 'Its head is against the wall shared with bedroom 2. There is a bedside table on each side.', finish: 'Walnut headboard with a fabric wall panel in deep taupe.' },
  { id: 'Bedroom3_Wardrobe', room: 'Bedroom3', name: 'Wardrobe', text: 'Beside the door, on the wall towards the hall.', finish: 'Walnut doors.' },
  { id: 'Bedroom3_Desk', room: 'Bedroom3', name: 'Desk', text: 'Against the west wall, close to the window.', finish: 'Walnut top.' },

  { id: 'CommonBath_Shower', room: 'CommonBath', name: 'Shower', text: 'Takes the whole width of the room and is level with the floor.', finish: 'Travertine, clear glass screen, brushed brass fittings.' },
  { id: 'CommonBath_Vanity', room: 'CommonBath', name: 'Vanity', text: 'One basin, along the wall opposite the shower.', finish: 'Mirror above, travertine top, oak drawers.' },
  { id: 'CommonBath_Toilet', room: 'CommonBath', name: 'Toilet', text: 'Between the vanity and the shower.', finish: 'Wall-hung white ceramic.' },

  { id: 'Utility_Laundry', room: 'Utility', name: 'Washer and dryer', text: 'In the corner of the room, which has a sliding door towards the hall.', finish: 'The models are not chosen yet.' },
  { id: 'Utility_Sink', room: 'Utility', name: 'Sink and worktop', text: 'A sink for hand washing, with room beside it to fold clothes.', finish: 'Travertine-look worktop, oak shelves above.' },

  { id: 'Balcony_Space', room: 'Balcony', name: 'Living balcony', text: 'Opens from the dining area through sliding glass doors. A clear glass railing keeps the view open.', finish: 'Stone deck, two lounge chairs, a table and a planter.', at: { area: [5.62, 9.08, 9.35, 9.16], low: 0, high: 1.05 }, outlook: 'South, across the harbour' },
  { id: 'MasterBalcony_Space', room: 'MasterBalcony', name: 'Bedroom balcony', text: 'Wraps round the corner of the master bedroom and is reached only from there.', finish: 'Stone deck, one lounger and a planter.', at: { area: [12.65, 9.08, 17.79, 9.16], low: 0, high: 1.05 }, outlook: 'South and east' },
  { id: 'MasterBalcony_Lounger', room: 'MasterBalcony', name: 'Lounger', text: 'Lies along the railing, facing the water.', finish: 'Timber frame, outdoor cushion.' },
];

const DETAILS: Record<string, readonly Detail[]> = { 'corner-bay': CORNER_BAY_DETAILS };

export const detailsOf = (plan: ApartmentPlan): readonly Detail[] => DETAILS[plan.id] ?? [];
export const detailsIn = (plan: ApartmentPlan, room: string): Detail[] => detailsOf(plan).filter((d) => d.room === room);
export const detailOf = (plan: ApartmentPlan, id: string): Detail | undefined => detailsOf(plan).find((d) => d.id === id);

/** Its size, read from the plan so that the words can't disagree with the drawing. Null for a window. */
export function sizeText(plan: ApartmentPlan, { id, room, at }: Detail): string | null {
  const item = plan.items.find((i) => i.id === id);
  if (item) {
    const [x0, z0, x1, z1] = item.area;
    const sides = [x1 - x0, z1 - z0].sort((a, b) => b - a);
    return `${sides.map((s) => s.toFixed(2).replace(/0$/, '')).join(' × ')} m`;
  }
  const space = at && plan.rooms.find((r) => r.id === room && r.outside);
  return space ? `${Math.round(roomSize(space))} m²` : null;
}
