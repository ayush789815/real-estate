import { BUILDING as B, ROOF_Y } from './building.ts';
import { HOMES } from './homes.ts';

/**
 * SAMPLE TEXT. Replace it with the developer's own words and facts, then set
 * `sample` to false. A fact without a value is shown as not announced: never
 * fill one in with a guess.
 */
export const ABOUT: { sample: boolean; words: readonly string[]; facts: readonly { name: string; value: string | null }[] } = {
  sample: true,
  words: [
    'Oriel starts from something people ask in every empty room: what is the light like?',
    'So the building follows the sun. Every living room faces the water, every home has a window to stand in, and the bays move along from floor to floor to let the sun in.',
  ],
  facts: [
    { name: 'Homes', value: `${HOMES.length}, on ${B.homesFloors} floors` },
    { name: 'Height', value: `${Math.round(ROOF_Y)} metres to the roof` },
    { name: 'Developer', value: null },
    { name: 'Architect', value: null },
    { name: 'Address', value: null },
    { name: 'Completion', value: null },
  ],
};
