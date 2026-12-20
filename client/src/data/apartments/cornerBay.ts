import type { ApartmentPlan, Item, Rect } from './plan.ts';

/**
 * Accepted by the client for building the walkthrough. NOT an architect's
 * drawing, and not to be used for sales or construction. The outer walls,
 * windows and bay are those of the placeholder building; everything inside is a
 * suggestion. See docs/SHOW-HOME-PLAN.md for the assumptions behind it.
 */

const row = (count: number, first: Rect, dx: number, dz: number, make: (n: number, area: Rect) => Item): Item[] =>
  Array.from({ length: count }, (_, i) => make(i + 1, [first[0] + dx * i, first[1] + dz * i, first[2] + dx * i, first[3] + dz * i]));

export const CORNER_BAY: ApartmentPlan = {
  id: 'corner-bay',
  revision: 'P1.1',
  acceptedBy: 'client',
  modelledIn: '0603',
  homes: ['0303', '0603', '0903'],

  rooms: [
    { id: 'Foyer', name: 'Entrance foyer', area: [[5.62, -7.35, 7.78, -0.08], [7.78, -7.35, 8.5, -3.52]] },
    { id: 'Hall', name: 'Bedroom hall', area: [[7.78, -3.4, 13.26, -2.2], [12.16, -2.2, 13.26, -0.4]] },
    { id: 'Kitchen', name: 'Kitchen', area: [[5.62, -0.08, 12.04, 1.87], [5.62, 1.87, 12.64, 3.25]] },
    { id: 'Dining', name: 'Dining area', area: [[5.62, 3.25, 8.1, 7.43]] },
    { id: 'Living', name: 'Living room', area: [[8.1, 3.25, 12.64, 7.43], [9.46, 7.43, 12.54, 10.08]] },
    { id: 'Master', name: 'Master bedroom', area: [[12.76, 1.87, 16.35, 7.43]] },
    { id: 'Dressing', name: 'Dressing room', area: [[12.16, -0.28, 16.35, 1.75]] },
    { id: 'MasterBath', name: 'Master bathroom', area: [[13.38, -3.4, 16.35, -0.4]] },
    { id: 'Bedroom2', name: 'Bedroom 2', area: [[12.16, -7.35, 16.35, -3.52]] },
    { id: 'Bedroom3', name: 'Bedroom 3', area: [[8.62, -7.35, 12.04, -3.52]] },
    { id: 'CommonBath', name: 'Common bathroom', area: [[9.72, -2.08, 12.04, -0.2]] },
    { id: 'Utility', name: 'Utility room', area: [[7.9, -2.08, 9.6, -0.2]] },
    { id: 'Balcony', name: 'Living balcony', area: [[5.62, 7.57, 9.35, 9.12]], outside: true },
    { id: 'MasterBalcony', name: 'Bedroom balcony', area: [[12.65, 7.57, 17.77, 9.12], [16.65, 3.3, 17.77, 7.57]], outside: true },
  ],

  walls: [
    // Outer walls: party wall, north wall between windows, east wall around its windows.
    [5.38, -7.65, 5.62, 8.95],
    [5.62, -7.65, 5.88, -7.35], [7.32, -7.65, 8.62, -7.35], [9.52, -7.65, 10.28, -7.35],
    [11.72, -7.65, 12.48, -7.35], [13.92, -7.65, 14.68, -7.35], [16.12, -7.65, 16.65, -7.35],
    [5.88, -7.65, 7.32, -7.35],
    [16.35, -7.35, 16.65, -3.4], [16.35, -1.4, 16.65, 3.5],
    // Sides of the bay.
    [9.35, 7.43, 9.46, 10.3], [12.54, 7.43, 12.65, 10.3],
    // Inner walls.
    [8.5, -7.35, 8.62, -3.52],
    [12.04, -7.35, 12.16, -3.52],
    [7.78, -3.52, 16.35, -3.4],
    [7.78, -2.2, 12.16, -2.08],
    [7.78, -2.08, 7.9, -0.2],
    [9.6, -2.08, 9.72, -0.2],
    [7.78, -0.2, 12.16, -0.08],
    [12.04, -2.08, 12.16, -0.2],
    [12.04, -0.08, 12.16, 1.87],
    [13.26, -3.4, 13.38, -0.4],
    [12.16, -0.4, 16.35, -0.28],
    [12.16, 1.75, 16.35, 1.87],
    [12.64, 1.87, 12.76, 7.43],
  ],

  glass: [
    [8.62, -7.53, 9.52, -7.47], [10.28, -7.53, 11.72, -7.47], [12.48, -7.53, 13.92, -7.47], [14.68, -7.53, 16.12, -7.47],
    [16.47, -3.4, 16.53, -1.4], [16.47, 3.5, 16.53, 7.5],
    [5.62, 7.43, 9.35, 7.57], [12.65, 7.43, 16.53, 7.57],
    [9.46, 10.05, 12.54, 10.11],
  ],

  railings: [
    [5.62, 9.1, 9.35, 9.14],
    [12.65, 9.1, 17.79, 9.14], [17.75, 3.28, 17.79, 9.1], [16.65, 3.26, 17.79, 3.3],
  ],

  doorways: [
    { id: 'Entrance', rooms: ['Foyer', 'Outside'], gap: [6.05, -7.65, 7.15, -7.35], kind: 'hinged' },
    { id: 'Foyer_Hall', rooms: ['Foyer', 'Hall'], gap: [7.78, -3.4, 7.78, -2.2], kind: 'open' },
    { id: 'Foyer_Kitchen', rooms: ['Foyer', 'Kitchen'], gap: [5.62, -0.08, 7.78, -0.08], kind: 'open' },
    { id: 'Hall_Bedroom3', rooms: ['Hall', 'Bedroom3'], gap: [8.72, -3.52, 9.62, -3.4], kind: 'hinged' },
    { id: 'Hall_Bedroom2', rooms: ['Hall', 'Bedroom2'], gap: [12.26, -3.52, 13.16, -3.4], kind: 'hinged' },
    { id: 'Hall_Utility', rooms: ['Hall', 'Utility'], gap: [8, -2.2, 8.9, -2.08], kind: 'pocket', pocket: 'east' },
    { id: 'Hall_CommonBath', rooms: ['Hall', 'CommonBath'], gap: [10.22, -2.2, 11.12, -2.08], kind: 'pocket', pocket: 'east' },
    { id: 'Hall_Dressing', rooms: ['Hall', 'Dressing'], gap: [12.26, -0.4, 13.16, -0.28], kind: 'hinged' },
    { id: 'Dressing_MasterBath', rooms: ['Dressing', 'MasterBath'], gap: [14.1, -0.4, 15, -0.28], kind: 'pocket', pocket: 'west' },
    { id: 'Dressing_Master', rooms: ['Dressing', 'Master'], gap: [12.86, 1.75, 13.9, 1.87], kind: 'open' },
    { id: 'Dining_Balcony', rooms: ['Dining', 'Balcony'], gap: [7.95, 7.43, 9.25, 7.57], kind: 'sliding' },
    { id: 'Master_MasterBalcony', rooms: ['Master', 'MasterBalcony'], gap: [12.95, 7.43, 14.45, 7.57], kind: 'sliding' },
  ],

  items: [
    { id: 'Foyer_Coats', room: 'Foyer', name: 'Coat cupboard', area: [7.78, -7.35, 8.5, -5.5] },
    { id: 'Foyer_Storage', room: 'Foyer', name: 'Storage cupboard', area: [7.78, -5.45, 8.5, -3.52] },
    { id: 'Foyer_Console', room: 'Foyer', name: 'Console and mirror', area: [5.62, -2.9, 5.97, -1.5] },

    { id: 'Kitchen_Refrigerator', room: 'Kitchen', name: 'Refrigerator', area: [7.9, -0.08, 8.8, 0.57] },
    { id: 'Kitchen_Ovens', room: 'Kitchen', name: 'Oven and microwave', area: [8.8, -0.08, 9.4, 0.57] },
    { id: 'Kitchen_Hob', room: 'Kitchen', name: 'Hob and worktop', area: [9.4, -0.08, 12.04, 0.55] },
    { id: 'Kitchen_Island', room: 'Kitchen', name: 'Island, sink, dishwasher', area: [8.7, 1.6, 11.5, 2.65] },
    ...row(4, [8.95, 2.72, 9.4, 3.17], 0.62, 0, (n, area) => ({ id: `Kitchen_Stool_${n}`, room: 'Kitchen', name: 'Stool', area })),

    { id: 'Dining_Table', room: 'Dining', name: 'Dining table', area: [6.55, 4.2, 7.45, 6.3] },
    ...row(3, [6.08, 4.35, 6.53, 4.8], 0, 0.68, (n, area) => ({ id: `Dining_Chair_${n}`, room: 'Dining', name: 'Chair', area })),
    ...row(3, [7.47, 4.35, 7.92, 4.8], 0, 0.68, (n, area) => ({ id: `Dining_Chair_${n + 3}`, room: 'Dining', name: 'Chair', area })),

    { id: 'Living_Sofa', room: 'Living', name: 'Sofa', area: [8.75, 3.95, 9.7, 6.55] },
    { id: 'Living_Armchair', room: 'Living', name: 'Armchair', area: [10.4, 3.35, 11.2, 4.1] },
    { id: 'Living_CoffeeTable', room: 'Living', name: 'Coffee table', area: [10.3, 4.8, 11.1, 5.8] },
    { id: 'Living_Television', room: 'Living', name: 'Television wall', area: [12.24, 3.6, 12.64, 6.6] },
    { id: 'Living_BaySeat', room: 'Living', name: 'Bay window seat', area: [9.48, 9.28, 12.52, 9.98] },

    { id: 'Master_Bed', room: 'Master', name: 'King bed', area: [12.76, 3.55, 14.96, 5.45] },
    { id: 'Master_Bedside_1', room: 'Master', name: 'Bedside', area: [12.76, 2.95, 13.21, 3.5] },
    { id: 'Master_Bedside_2', room: 'Master', name: 'Bedside', area: [12.76, 5.5, 13.21, 6.05] },
    { id: 'Master_Armchair', room: 'Master', name: 'Armchair', area: [15.4, 6.35, 16.15, 7.1] },

    { id: 'Dressing_Wardrobe', room: 'Dressing', name: 'Wardrobe', area: [14.1, 1.15, 16.35, 1.75] },
    { id: 'Dressing_Table', room: 'Dressing', name: 'Dressing table', area: [15.05, -0.28, 16.25, 0.17] },

    { id: 'MasterBath_Bath', room: 'MasterBath', name: 'Freestanding bath', area: [15.5, -3.25, 16.28, -1.55] },
    { id: 'MasterBath_Shower', room: 'MasterBath', name: 'Walk-in shower', area: [13.38, -3.4, 14.9, -2.45], walkable: true },
    { id: 'MasterBath_Vanity', room: 'MasterBath', name: 'Double vanity', area: [13.38, -2.2, 13.9, -0.6] },
    { id: 'MasterBath_Toilet', room: 'MasterBath', name: 'Toilet', area: [15.1, -1.1, 15.5, -0.4] },

    { id: 'Bedroom2_Bed', room: 'Bedroom2', name: 'Queen bed', area: [14.2, -6.35, 16.35, -4.65] },
    { id: 'Bedroom2_Bedside_1', room: 'Bedroom2', name: 'Bedside', area: [15.9, -6.85, 16.35, -6.4] },
    { id: 'Bedroom2_Bedside_2', room: 'Bedroom2', name: 'Bedside', area: [15.9, -4.6, 16.35, -4.15] },
    { id: 'Bedroom2_Wardrobe', room: 'Bedroom2', name: 'Wardrobe', area: [12.16, -6.9, 12.76, -4.6] },
    { id: 'Bedroom2_Desk', room: 'Bedroom2', name: 'Desk', area: [13, -7.3, 14.2, -6.75] },
    { id: 'Bedroom2_DeskChair', room: 'Bedroom2', name: 'Chair', area: [13.4, -6.73, 13.85, -6.35] },

    { id: 'Bedroom3_Bed', room: 'Bedroom3', name: 'Double bed', area: [9.95, -6.55, 12.04, -5] },
    { id: 'Bedroom3_Bedside_1', room: 'Bedroom3', name: 'Bedside', area: [11.64, -7, 12.04, -6.6] },
    { id: 'Bedroom3_Bedside_2', room: 'Bedroom3', name: 'Bedside', area: [11.64, -4.95, 12.04, -4.55] },
    { id: 'Bedroom3_Wardrobe', room: 'Bedroom3', name: 'Wardrobe', area: [9.8, -4.12, 12.04, -3.52] },
    { id: 'Bedroom3_Desk', room: 'Bedroom3', name: 'Desk', area: [8.62, -6.9, 9.15, -5.7] },

    { id: 'CommonBath_Shower', room: 'CommonBath', name: 'Shower', area: [11.14, -2.08, 12.04, -0.2], walkable: true },
    { id: 'CommonBath_Vanity', room: 'CommonBath', name: 'Vanity', area: [9.72, -1.35, 10.2, -0.25] },
    { id: 'CommonBath_Toilet', room: 'CommonBath', name: 'Toilet', area: [10.5, -0.9, 10.9, -0.2] },

    { id: 'Utility_Laundry', room: 'Utility', name: 'Washer and dryer', area: [8.98, -0.85, 9.6, -0.2] },
    { id: 'Utility_Sink', room: 'Utility', name: 'Sink and worktop', area: [7.9, -0.8, 8.95, -0.2] },

    { id: 'Balcony_Seat_1', room: 'Balcony', name: 'Lounge chair', area: [5.75, 8.1, 6.45, 8.8] },
    { id: 'Balcony_Table', room: 'Balcony', name: 'Outdoor table', area: [6.6, 8.2, 7.1, 8.7] },
    { id: 'Balcony_Seat_2', room: 'Balcony', name: 'Lounge chair', area: [7.25, 8.1, 7.95, 8.8] },
    { id: 'Balcony_Planter', room: 'Balcony', name: 'Planter', area: [8.95, 8.75, 9.3, 9.08] },
    { id: 'MasterBalcony_Lounger', room: 'MasterBalcony', name: 'Lounger', area: [15.1, 8.3, 17, 8.95] },
    { id: 'MasterBalcony_Planter', room: 'MasterBalcony', name: 'Planter', area: [16.75, 3.35, 17.65, 3.8] },
  ],

  views: [
    { room: 'Foyer', from: [6.7, -6.4], to: [6.9, 7.4] },
    { room: 'Hall', from: [8.3, -2.8], to: [13, -2.8] },
    { room: 'Kitchen', from: [8.15, 2.95], to: [10.8, 0.4] },
    { room: 'Dining', from: [7.8, 3.6], to: [6.9, 5.8] },
    { room: 'Living', from: [8.45, 3.5], to: [11.6, 8] },
    { room: 'Master', from: [15.9, 2.4], to: [13.6, 5.6] },
    { room: 'Dressing', from: [13.2, 0.4], to: [16, 1.1] },
    { room: 'MasterBath', from: [14.5, -0.75], to: [15.6, -2.9] },
    { room: 'Bedroom2', from: [13.1, -4], to: [15.4, -6.2] },
    { room: 'Bedroom3', from: [9.2, -4], to: [11.2, -6.2] },
    { room: 'CommonBath', from: [10.5, -1.75], to: [11.6, -0.4] },
    { room: 'Utility', from: [8.45, -1.7], to: [9.1, -0.4] },
    { room: 'Balcony', from: [8.5, 8.1], to: [8.7, 20] },
    { room: 'MasterBalcony', from: [17.2, 5.6], to: [18.4, 14] },
  ],
};
