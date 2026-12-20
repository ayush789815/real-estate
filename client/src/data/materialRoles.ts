/**
 * What a material is, as far as the site's lighting and shaders care. Shared by
 * the import pipeline and the app. Keep this file free of runtime imports.
 */
export type MaterialRole =
  | 'concrete'
  | 'metal'
  | 'glass'
  | 'timber'
  | 'stone'
  | 'interior'
  | 'fabric'
  | 'leaf'
  | 'grass'
  | 'lamp'
  | 'ground'
  | 'mirror'
  | 'water'
  | 'screen'
  | 'unknown';

/** Prefixes from docs/MODEL-SPEC.md. Anything after the prefix is the artist's own. */
export const ROLE_PREFIXES: Record<string, MaterialRole> = {
  CON: 'concrete',
  MTL: 'metal',
  GLS: 'glass',
  TIM: 'timber',
  STN: 'stone',
  INT: 'interior',
  FAB: 'fabric',
  VEG: 'leaf',
  LMP: 'lamp',
  GND: 'ground',
  MIR: 'mirror',
  WAT: 'water',
  SCR: 'screen',
};

/** Names used by the generated placeholder. */
const PLACEHOLDER_NAMES: Record<string, MaterialRole> = {
  Concrete: 'concrete',
  Bronze: 'metal',
  Glass: 'glass',
  Timber: 'timber',
  Bark: 'timber',
  Paving: 'stone',
  Interior: 'interior',
  Lamp: 'lamp',
  Foliage: 'leaf',
  Grass: 'grass',
  Terrain: 'ground',
};

/** Finds a material's role from its name, ignoring the `.001` Blender adds to copies. */
export function roleOf(name: string): MaterialRole {
  const clean = name.replace(/\.\d{3}$/, '');
  if (Object.hasOwn(PLACEHOLDER_NAMES, clean)) return PLACEHOLDER_NAMES[clean];
  const prefix = /^([A-Za-z]{3})_/.exec(clean)?.[1].toUpperCase() ?? '';
  if (!Object.hasOwn(ROLE_PREFIXES, prefix)) return 'unknown';
  const role = ROLE_PREFIXES[prefix];
  return role === 'leaf' && /^VEG_grass/i.test(clean) ? 'grass' : role;
}

/** Brightest lamp light a light mask can hold: a green value of 1 means this much. */
export const MASK_LAMP_RANGE = 4;
