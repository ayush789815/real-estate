import { chooseModels, type ModelSet } from './modelSets';

const sets = Object.values(import.meta.glob<ModelSet>('./model-sets/*.json', { eager: true, import: 'default' }));

/** Phones, and anything as small. */
export const compact = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;

/** Chosen once per visit. ?model=placeholder, draft or production shows that set. */
export const MODELS = chooseModels(sets, {
  requested: new URLSearchParams(window.location.search).get('model'),
  compact,
});

const BYTES = new Map(
  sets.flatMap((s) => Object.values(s.files).filter((f) => f !== undefined).map((f) => [f.url, f.bytes] as const)),
);
export const bytesOf = (url: string): number => BYTES.get(url) ?? 1_000_000;
