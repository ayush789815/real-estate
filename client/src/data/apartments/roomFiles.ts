import type { ApartmentPlan } from './plan.ts';

/**
 * How a show home is divided into GLB files. Each can be replaced without
 * touching the others. Limits come from docs/INTERIOR-SPEC.md, section 3.
 */
export const ROOM_FILES = {
  shell: { rooms: [], triangles: 20_000 },
  foyer: { rooms: ['Foyer', 'Hall'], triangles: 25_000 },
  living: { rooms: ['Living', 'Dining'], triangles: 120_000 },
  kitchen: { rooms: ['Kitchen'], triangles: 85_000 },
  balcony: { rooms: ['Balcony', 'MasterBalcony'], triangles: 40_000 },
  master: { rooms: ['Master', 'Dressing'], triangles: 110_000 },
  master_bath: { rooms: ['MasterBath'], triangles: 60_000 },
  bedroom2: { rooms: ['Bedroom2'], triangles: 50_000 },
  bedroom3: { rooms: ['Bedroom3'], triangles: 50_000 },
  common_bath: { rooms: ['CommonBath'], triangles: 30_000 },
  utility: { rooms: ['Utility'], triangles: 10_000 },
} as const satisfies Record<string, { rooms: readonly string[]; triangles: number }>;

export type RoomFileId = keyof typeof ROOM_FILES;
export const ROOM_FILE_IDS = Object.keys(ROOM_FILES) as RoomFileId[];
export const isRoomFile = (name: string): name is RoomFileId => Object.hasOwn(ROOM_FILES, name);

export const roomsIn = (file: RoomFileId): readonly string[] => ROOM_FILES[file].rooms;
export function fileOf(room: string): RoomFileId {
  const file = ROOM_FILE_IDS.find((id) => roomsIn(id).includes(room));
  if (!file) throw new Error(`No file holds a room called ${room}`);
  return file;
}

/** What the plan calls everything beyond the front door and the windows. */
export const OUTSIDE = 'Outside';

/** Kitchen, dining and living are one space, with nothing between them on the plan. */
export const ONE_SPACE = [['Kitchen', 'Dining'], ['Kitchen', 'Living'], ['Dining', 'Living']] as const;

/** How many of `links` it takes to get from one room to every other; a link that isn't `counted` is free. */
function reachable<L extends { rooms: readonly [string, string] }>(links: readonly L[], from: string, counted: (link: L) => boolean): Map<string, number> {
  const far = new Map([[from, 0]]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const link of links) {
      const step = counted(link) ? 1 : 0;
      for (const [a, b] of [link.rooms, [link.rooms[1], link.rooms[0]]]) {
        const there = (far.get(a) ?? Infinity) + step;
        if (a === OUTSIDE || b === OUTSIDE || there >= (far.get(b) ?? Infinity)) continue;
        far.set(b, there);
        changed = true;
      }
    }
  }
  return far;
}

const linksIn = (plan: ApartmentPlan) => [...plan.doorways, ...ONE_SPACE.map((rooms) => ({ rooms, kind: 'open' as const }))];

/** How far other rooms are from this one: doors count most, open archways a little. */
export function roomsApart(plan: ApartmentPlan, room: string): (other: string) => number {
  const links = linksIn(plan);
  const steps = reachable(links, room, () => true);
  const doors = reachable(links, room, (l) => l.kind !== 'open');
  return (other) => (doors.get(other) ?? Infinity) * 100 + (steps.get(other) ?? Infinity);
}

/**
 * Every file, nearest first for someone standing in `room`, with the number of
 * doors between. Open archways don't count as doors, because you see through
 * them. The shell holds the doors and the walls' limits, so it leads.
 */
export function filesByDistance(plan: ApartmentPlan, room: string): { file: RoomFileId; doors: number }[] {
  const links = linksIn(plan);
  const steps = reachable(links, room, () => true);
  const doors = reachable(links, room, (l) => l.kind !== 'open');
  const nearest = (file: RoomFileId, from: Map<string, number>) =>
    file === 'shell' ? 0 : Math.min(...roomsIn(file).map((r) => from.get(r) ?? Infinity));
  return [...ROOM_FILE_IDS]
    .sort((a, b) => Number(b === 'shell') - Number(a === 'shell') || nearest(a, steps) - nearest(b, steps))
    .map((file) => ({ file, doors: nearest(file, doors) }));
}

/** The files that have to be there before a room can be shown: everything seen without passing a door. */
export function filesInView(plan: ApartmentPlan, room: string): RoomFileId[] {
  // Asked for every frame, so worked out once.
  const known = inView.get(plan) ?? new Map<string, RoomFileId[]>();
  inView.set(plan, known);
  const files = known.get(room) ?? filesByDistance(plan, room).filter((f) => f.doors === 0).map((f) => f.file);
  known.set(room, files);
  return files;
}
const inView = new WeakMap<ApartmentPlan, Map<string, RoomFileId[]>>();
