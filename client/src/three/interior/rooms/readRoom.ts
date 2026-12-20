import type { Object3D } from 'three';

type Purpose = 'room' | 'item' | 'view' | 'hotspot' | 'lamp' | 'door' | 'collision';

/** Everything with a job in one room file, by its name on the plan. */
export type RoomParts = Record<Purpose, Map<string, Object3D>>;

/**
 * Finds a room's named objects. The importer writes each one's purpose into the
 * file, so nothing here depends on how a model was built.
 */
export function readRoom(root: Object3D): RoomParts {
  const parts: RoomParts = { room: new Map(), item: new Map(), view: new Map(), hotspot: new Map(), lamp: new Map(), door: new Map(), collision: new Map() };
  root.traverse((object) => {
    const { purpose, id } = object.userData as { purpose?: string; id?: string };
    if (purpose && id && Object.hasOwn(parts, purpose)) parts[purpose as Purpose].set(id, object);
  });
  // Limits are for walking into, not for looking at.
  for (const limits of parts.collision.values()) limits.visible = false;
  return parts;
}
