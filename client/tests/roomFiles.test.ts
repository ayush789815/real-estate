import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Document } from '@gltf-transform/core';
import { DoubleSide, Ray, Vector3 } from 'three';
import { buildBvh } from '../pipeline/lib/occlusion.ts';
import { checkRoom } from '../pipeline/rooms/check.ts';
import { readRooms } from '../pipeline/rooms/source.ts';
import { testRoomFile as deliver } from '../pipeline/rooms/testRooms.ts';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { overlap, type Rect } from '../src/data/apartments/plan.ts';
import { ROOM_FILE_IDS, filesByDistance, roomsIn, type RoomFileId } from '../src/data/apartments/roomFiles.ts';
import { chooseRooms, type RoomFile, type RoomSet } from '../src/data/apartments/roomSets.ts';

const FLOOR = 22.2;

// Which room is in which file

test('every room on the plan is in exactly one file', () => {
  const listed = ROOM_FILE_IDS.flatMap((f) => [...roomsIn(f)]);
  assert.deepEqual([...listed].sort(), plan.rooms.map((r) => r.id).sort());
});

test('the nearest rooms come first, and every room can be reached', () => {
  const from = (room: string) => filesByDistance(plan, room);
  assert.deepEqual(from('Foyer').slice(0, 2).map((f) => f.file), ['shell', 'foyer']);
  assert.equal(from('Master')[1].file, 'master');
  assert.ok(from('Master').findIndex((f) => f.file === 'master_bath') < from('Master').findIndex((f) => f.file === 'kitchen'));
  for (const { id } of plan.rooms) {
    assert.equal(from(id).length, ROOM_FILE_IDS.length);
    assert.ok([...roomsIn(from(id)[1].file)].includes(id), `${id} itself comes first`);
    assert.ok(from(id).every((f) => Number.isFinite(f.doors)), `every file is reachable from ${id}`);
  }
});

test('rooms seen through an archway count as near, rooms behind a door do not', () => {
  const doors = Object.fromEntries(filesByDistance(plan, 'Foyer').map((f) => [f.file, f.doors]));
  assert.deepEqual([doors.living, doors.kitchen, doors.balcony, doors.bedroom2], [0, 0, 1, 1]);
  assert.ok(doors.master_bath > 1);
});

test('viewpoints are in their own room, clear of walls and furniture', () => {
  assert.deepEqual(plan.views.map((v) => v.room).sort(), plan.rooms.map((r) => r.id).sort());
  for (const { room, from: [x, z] } of plan.views) {
    const body: Rect = [x - 0.25, z - 0.25, x + 0.25, z + 0.25];
    assert.ok(plan.rooms.find((r) => r.id === room)!.area.some((a) => x > a[0] && x < a[2] && z > a[1] && z < a[3]), `${room}: inside`);
    for (const solid of [...plan.walls, ...plan.railings, ...plan.items.filter((i) => !i.walkable).map((i) => i.area)]) {
      assert.ok(overlap(body, solid) < 1e-6, `${room}: not standing in something at ${solid}`);
    }
  }
});

// Which files a visitor gets

const entry = (id: string, status: RoomFile['status']): RoomFile => ({ url: id, bytes: 1, triangles: 1, status, revision: null });
const setOf = (id: RoomSet['id'], status: RoomFile['status'], files: readonly RoomFileId[] = ROOM_FILE_IDS): RoomSet => ({
  id,
  plan: 'corner-bay',
  files: Object.fromEntries(files.map((f) => [f, entry(`${id}/${f}`, status)])),
});
const testSet = setOf('test', 'placeholder');

test('visitors are never shown test rooms', () => {
  assert.deepEqual(chooseRooms([testSet], 'corner-bay'), { files: {}, open: false, hasTestRooms: false });
  const partly = chooseRooms([testSet, setOf('production', 'approved', ['master'])], 'corner-bay');
  assert.deepEqual(Object.keys(partly.files), ['master']);
  assert.equal(partly.open, false, 'one finished room does not open the home');
  assert.equal(chooseRooms([testSet, setOf('production', 'approved')], 'corner-bay').open, true);
});

test('a draft room is shown among the best rooms there are', () => {
  const chosen = chooseRooms([testSet, setOf('production', 'approved', ['kitchen']), setOf('draft', 'draft', ['master'])], 'corner-bay', 'draft');
  assert.equal(chosen.files.master?.url, 'draft/master');
  assert.equal(chosen.files.kitchen?.url, 'production/kitchen');
  assert.equal(chosen.files.utility?.url, 'test/utility');
  assert.equal(chosen.open, false);
  assert.equal(chosen.hasTestRooms, true);
  assert.equal(chooseRooms([testSet], 'corner-bay', 'constructor').open, false);
  assert.deepEqual(chooseRooms([testSet], 'somewhere-else', 'test').files, {});
});

// Checks on delivered files

const check = (doc: Document, file: RoomFileId, lights?: Set<string>) => checkRoom(doc, readRooms(doc, plan), file, plan, lights);
const codes = (doc: Document, file: RoomFileId, lights?: Set<string>) => check(doc, file, lights).map((i) => `${i.level}:${i.code}`);
const node = (doc: Document, name: string) => doc.getRoot().listNodes().find((n) => n.getName() === name)!;

test('a correct room passes without comment', () => {
  for (const file of ROOM_FILE_IDS) assert.deepEqual(check(deliver(file), file), [], file);
});

test('mistakes are caught and named', () => {
  const broken = (change: (doc: Document) => void, lights?: Set<string>) => {
    const doc = deliver('master');
    change(doc);
    return check(doc, 'master', lights).map((i) => `${i.level}:${i.code} ${i.message}`).join('\n');
  };
  const scene = (doc: Document) => doc.getRoot().listScenes()[0];
  assert.match(broken((d) => scene(d).listChildren().forEach((n) => n.setScale([100, 100, 100]))), /error:scale .*metres/);
  assert.match(broken((d) => scene(d).listChildren().forEach((n) => n.setTranslation([0, -FLOOR, 0]))), /error:place .*22\.2 m/);
  assert.match(broken((d) => void node(d, 'Master').setName('MasterBedroom')), /error:rooms .*Master/);
  assert.match(broken((d) => void node(d, 'Item_Master_Bed').setName('Bed')), /warning:items .*Item_Master_Bed/);
  assert.match(broken((d) => void node(d, 'Item_Master_Bedside_2').setName('Item_Master_Bedside_1')), /error:names .*Item_Master_Bedside_1/);
  assert.match(broken((d) => void node(d, 'Item_Master_Armchair').setTranslation([13, FLOOR, 2.5])), /warning:drift .*Armchair/);
  assert.match(broken((d) => void node(d, 'View_Master_Main').setName('Camera')), /warning:views .*Master/);
  assert.match(broken((d) => scene(d).addChild(node(d, 'Item_Master_Bed'))), /error:loose/);
  assert.match(broken(() => {}, new Set(['sky'])), /error:light .*master_sun\.png/);
  assert.ok(codes(deliver('kitchen'), 'utility').includes('error:rooms'), 'a room saved under the wrong name');
});

test('a doorway that is not on the plan is refused', () => {
  const doc = deliver('shell');
  node(doc, 'Door_Hall_Utility').setName('Door_Hall_Cellar');
  assert.deepEqual(codes(doc, 'shell'), ['warning:doors', 'error:doors']);
});

// The test rooms themselves

test('the test rooms have no holes: every line of sight ends on a surface, glass or an open balcony door', () => {
  const pieces = [];
  for (const file of ROOM_FILE_IDS) {
    for (const m of readRooms(deliver(file), plan).meshes) if (m.purpose !== 'collision') pieces.push(...m.pieces);
  }
  const bvh = buildBvh(pieces);
  const ray = new Ray();
  const out: string[] = [];
  for (const { room, from } of plan.views) {
    if (plan.rooms.find((r) => r.id === room)!.outside) continue;
    ray.origin.set(from[0], FLOOR + 1.6, from[1]);
    for (let i = 0; i < 6000; i++) {
      // Evenly spread directions.
      const y = 1 - (2 * (i + 0.5)) / 6000;
      const a = i * 2.399963;
      ray.direction.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      const hit = bvh.raycastFirst(ray, DoubleSide);
      if (hit && hit.distance < 25) continue;
      const t = (7.5 - from[1]) / ray.direction.z;
      const x = from[0] + ray.direction.x * t;
      const balconyDoor = t > 0 && plan.doorways.some((d) => d.kind === 'sliding' && x > d.gap[0] - 0.02 && x < d.gap[2] + 0.02);
      if (!balconyDoor) out.push(`${room} towards ${new Vector3().copy(ray.direction).toArray().map((v) => v.toFixed(2))}`);
    }
  }
  assert.deepEqual(out.slice(0, 5), []);
});
