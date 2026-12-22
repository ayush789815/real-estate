import type { ModelFile, ModelStatus } from '../modelSets.ts';
import { ROOM_FILE_IDS, type RoomFileId } from './roomFiles.ts';

type Three<T> = [sky: T, sun: T, lamps: T];

/** Light baked for one file: how much sky, bounced sun and lamplight reaches each point, in one picture. */
export interface RoomLight {
  url: string;
  bytes: number;
  /** Width and height in pixels. */
  size: number;
  /** The brightness that full red, green and blue stand for. */
  scale: Three<number>;
  /** The colour each kind of light has picked up from the room. */
  tint: Three<[number, number, number]>;
}

export interface RoomFile extends ModelFile {
  /** Rooms are replaced one at a time, so each has a standing of its own. */
  status: ModelStatus;
  revision: string | null;
  /** Missing until the file comes with light maps. Simple light is used then. */
  light?: RoomLight;
}

/** Everything there is to download for a room file. */
export const bytesOf = (file: RoomFile): number => file.bytes + (file.light?.bytes ?? 0);

/** One folder of room files. `test` is generated from the plan; `draft` and `production` come from an artist. */
export interface RoomSet {
  id: 'test' | 'draft' | 'production';
  plan: string;
  files: Partial<Record<RoomFileId, RoomFile>>;
}

export interface RoomChoice {
  files: Partial<Record<RoomFileId, RoomFile>>;
  /** Every room is a real one, so visitors may come in. */
  open: boolean;
  /** At least one file is a grey stand-in, which has to be said on screen. */
  hasTestRooms: boolean;
}

/**
 * Visitors only ever get real rooms: without a request, missing ones stay
 * missing and the home stays closed. Asking for `draft` fills the gaps with
 * production rooms and then test rooms, so one new room can be judged in place.
 */
export function chooseRooms(sets: readonly RoomSet[], plan: string, requested?: string | null): RoomChoice {
  const from = (id: RoomSet['id']) => sets.find((s) => s.plan === plan && s.id === id)?.files ?? {};
  const order: Record<string, RoomSet['id'][]> = { test: ['test'], draft: ['draft', 'production', 'test'] };
  const sources = (requested && Object.hasOwn(order, requested) ? order[requested] : ['production' as const]).map(from);
  const files: RoomChoice['files'] = {};
  for (const id of ROOM_FILE_IDS) {
    const found = sources.find((s) => s[id])?.[id];
    if (found) files[id] = found;
  }
  const chosen = Object.values(files);
  const hasTestRooms = chosen.some((f) => f.status === 'placeholder');
  return { files, open: chosen.length === ROOM_FILE_IDS.length && !hasTestRooms, hasTestRooms };
}
