import type { Document } from '@gltf-transform/core';
import { BUILDING, floorY } from '../../src/data/building.ts';
import type { ApartmentPlan, Rect } from '../../src/data/apartments/plan.ts';
import { ROOM_FILES, roomsIn, type RoomFileId } from '../../src/data/apartments/roomFiles.ts';
import { checkMaterials, checkUvs, list, overlapping, type Issue } from '../model/check.ts';
import { triangles, type Piece } from '../model/source.ts';
import type { Purpose, RoomSource } from './source.ts';

export const LIGHT_KINDS = ['sky', 'sun', 'lamps'] as const;
/** Objects in one file before drawing them separately starts to cost. */
const MOST_OBJECTS = 150;
const COLLISION_TRIANGLES = 2000;
/** Furniture can move this far from the approved plan before it is worth a mention. */
const DRIFT = 0.5;

export interface Box {
  min: [number, number, number];
  max: [number, number, number];
}

export function boxOf(pieces: readonly Piece[]): Box {
  const box: Box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const { position } of pieces) {
    for (let i = 0; i < position.length; i++) {
      box.min[i % 3] = Math.min(box.min[i % 3], position[i]);
      box.max[i % 3] = Math.max(box.max[i % 3], position[i]);
    }
  }
  return box;
}

/** Checks one room file against docs/INTERIOR-SPEC.md and the floor plan. `lights` are the light maps delivered with it. */
export function checkRoom(document: Document, source: RoomSource, file: RoomFileId, plan: ApartmentPlan, lights: ReadonlySet<string> = new Set()): Issue[] {
  const issues: Issue[] = [];
  const error = (code: string, message: string) => issues.push({ level: 'error', code, message });
  const warn = (code: string, message: string) => issues.push({ level: 'warning', code, message });
  const pieces = source.meshes.flatMap((m) => m.pieces);
  const solid = source.meshes.filter((m) => m.purpose !== 'collision').flatMap((m) => m.pieces);
  const rooms = roomsIn(file);
  const ids = (purpose: Purpose) => source.named.filter((n) => n.purpose === purpose).map((n) => n.id);

  if (!pieces.length) {
    error('empty', 'The file has no geometry. Check that the objects were visible when it was exported');
    return issues;
  }

  // Place and size. A file that fails here would fail everything after it too.
  const floor = floorY(Number(plan.modelledIn.slice(0, 2)));
  const areas: readonly Rect[] = file === 'shell' ? plan.walls : plan.rooms.filter((r) => rooms.includes(r.id)).flatMap((r) => r.area);
  const bounds: Box = {
    min: [Math.min(...areas.map((a) => a[0])), floor, Math.min(...areas.map((a) => a[1]))],
    max: [Math.max(...areas.map((a) => a[2])), floor + BUILDING.floorHeight - BUILDING.slab, Math.max(...areas.map((a) => a[3]))],
  };
  const box = boxOf(solid.length ? solid : pieces);
  const size = [0, 2, 1].map((k) => (box.max[k] - box.min[k]).toFixed(1));
  if ([0, 1, 2].some((k) => box.max[k] - box.min[k] > 60)) {
    error('scale', `It measures ${size[0]} × ${size[1]} m and ${size[2]} m tall. Check that the scene is in metres and scale is applied`);
    return issues;
  }
  const off = [0, 1, 2].map((k) => Math.max(bounds.min[k] - 0.6 - box.min[k], box.max[k] - bounds.max[k] - 0.6, 0));
  if (Math.max(...off) > 0) {
    error(
      'place',
      `It runs ${Math.max(...off).toFixed(1)} m outside its rooms. Model it where it stands in the building: ` +
        `x ${bounds.min[0]} to ${bounds.max[0]}, z ${bounds.min[2]} to ${bounds.max[2]}, floor at ${floor.toFixed(1)} m`,
    );
  }

  // Names
  const named = source.named.map((n) => `${n.purpose} ${n.id}`);
  const twice = source.named.filter((n, i) => n.copy || named.indexOf(named[i]) !== i).map((n) => n.node.getName());
  if (twice.length) error('names', `Used more than once: ${list(twice)}`);
  const missing = rooms.filter((r) => !ids('room').includes(r));
  if (missing.length) error('rooms', `No object named ${list(missing)}. Parent everything in a room to an Empty with the room's name`);
  const strangers = ids('room').filter((r) => !rooms.includes(r));
  if (strangers.length) error('rooms', `These rooms belong in another file: ${list(strangers)}`);
  if (file !== 'shell') {
    const loose = source.meshes.filter((m) => !m.room).map((m) => m.node.getName());
    if (loose.length) error('loose', `Not inside any room: ${list(loose)}`);
  }

  // Furniture, against the plan
  const planned = plan.items.filter((i) => rooms.includes(i.room));
  const absent = planned.filter((i) => !ids('item').includes(i.id)).map((i) => `Item_${i.id}`);
  if (absent.length) warn('items', `On the plan but not in the file: ${list(absent)}`);
  for (const item of planned) {
    const parts = source.meshes.filter((m) => m.item === item.id).flatMap((m) => m.pieces);
    if (!parts.length) {
      if (ids('item').includes(item.id)) warn('items', `Item_${item.id} has nothing in it`);
      continue;
    }
    const { min, max } = boxOf(parts);
    const moved = Math.hypot((min[0] + max[0] - item.area[0] - item.area[2]) / 2, (min[2] + max[2] - item.area[1] - item.area[3]) / 2);
    if (moved > DRIFT) warn('drift', `Item_${item.id} stands ${moved.toFixed(1)} m from its place on the plan`);
  }
  const homeless = source.named.filter((n) => n.purpose === 'hotspot' && !ids('item').includes(n.id)).map((n) => n.node.getName());
  if (homeless.length) warn('hotspots', `No item of the same name: ${list(homeless)}`);
  const blind = rooms.filter((r) => !ids('view').some((v) => v.split('_')[0] === r));
  if (blind.length) warn('views', `No View_ in ${list(blind)}. The plan's viewpoint is used instead`);

  if (file === 'shell') checkShell(source, plan, error, warn);

  // Surfaces
  checkMaterials(document, pieces, warn);
  checkUvs(pieces, error);
  const total = triangles(solid);
  const limit = ROOM_FILES[file].triangles;
  if (total > limit) {
    const weight = new Map<string, number>();
    for (const m of source.meshes) {
      const name = m.item ? `Item_${m.item}` : m.node.getName();
      weight.set(name, (weight.get(name) ?? 0) + triangles(m.pieces));
    }
    const heaviest = [...weight].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, n]) => `${name} (${Math.round(n / 1000)}k)`);
    error('triangles', `${Math.round(total / 1000)}k triangles; the limit is ${limit / 1000}k. Heaviest: ${heaviest.join(', ')}`);
  }
  if (source.meshes.length > MOST_OBJECTS) warn('objects', `${source.meshes.length} separate objects; aim for ${MOST_OBJECTS}. Join small parts that share a material and never move`);

  // Light
  if (lights.size) {
    const none = LIGHT_KINDS.filter((k) => !lights.has(k));
    if (none.length) error('light', `Light maps come in threes. Missing: ${list(none.map((k) => `${file}_${k}.png`))}`);
    const bare = solid.filter((p) => !p.lightUv && p.role !== 'glass').map((p) => p.name);
    if (bare.length) error('light', `No second UV map for the light: ${list(bare)}`);
    const mapped = solid.filter((p) => p.lightUv);
    const outside = mapped.filter((p) => p.lightUv!.some((v) => v < -0.001 || v > 1.001)).map((p) => p.name);
    if (outside.length) error('light', `Light UVs run outside the image: ${list(outside)}`);
    const clash = overlapping(mapped);
    if (clash.length) error('light', `Light UVs overlap: ${list(clash)}`);
  }
  return issues;
}

function checkShell(source: RoomSource, plan: ApartmentPlan, error: (c: string, m: string) => void, warn: (c: string, m: string) => void): void {
  const doors = plan.doorways.filter((d) => d.kind !== 'open').map((d) => d.id);
  const found = source.named.filter((n) => n.purpose === 'door').map((n) => n.id);
  const absent = doors.filter((d) => !found.includes(d));
  if (absent.length) warn('doors', `No door for ${list(absent.map((d) => `Door_${d}`))}`);
  const extra = found.filter((d) => !doors.includes(d));
  if (extra.length) error('doors', `Not a doorway on the plan: ${list(extra.map((d) => `Door_${d}`))}`);

  const collision = source.meshes.filter((m) => m.purpose === 'collision').flatMap((m) => m.pieces);
  if (!collision.length) {
    warn('collision', "There is no Collision shape. The plan's walls and furniture are used instead");
    return;
  }
  const count = triangles(collision);
  if (count > COLLISION_TRIANGLES) error('collision', `Collision has ${count} triangles; the limit is ${COLLISION_TRIANGLES}. Use plain boxes`);
}
