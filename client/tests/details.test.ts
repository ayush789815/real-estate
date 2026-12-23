import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Group, Mesh, BoxGeometry, Vector3, type Object3D } from 'three';
import { createRng } from '../pipeline/lib/random.ts';
import { readRooms } from '../pipeline/rooms/source.ts';
import { testRoomFile } from '../pipeline/rooms/testRooms.ts';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { detailsIn, detailsOf, sizeText } from '../src/data/apartments/details.ts';
import { sizeOf } from '../src/data/apartments/plan.ts';
import { ROOM_FILE_IDS } from '../src/data/apartments/roomFiles.ts';
import { solids } from '../src/data/apartments/solids.ts';
import { tourOf } from '../src/data/apartments/tour.ts';
import { floorY } from '../src/data/building.ts';
import { readSpots, readWalls } from '../src/three/interior/hotspots/readSpots.ts';
import { NEAR, SpotField } from '../src/three/interior/hotspots/SpotField.ts';
import { nearestClear } from '../src/three/interior/walk/collision.ts';
import { grounds } from './grounds.ts';

const FLOOR = floorY(6);
const EYE = 1.6;
const PIXEL = ((60 / 180) * Math.PI) / 900;
const details = detailsOf(plan);
const rooms = new Set(plan.rooms.map((r) => r.id));

/** The test rooms' named objects, as the website finds them. */
const found = { item: new Map<string, Object3D>(), hotspot: new Map<string, Object3D>(), door: new Map<string, Object3D>() };
for (const file of ROOM_FILE_IDS) {
  const { named, meshes } = readRooms(testRoomFile(file), plan);
  for (const { purpose, id, position, node } of named) {
    if (purpose !== 'item' && purpose !== 'hotspot' && purpose !== 'door') continue;
    const object = new Group();
    object.position.fromArray(position);
    const corners = meshes.filter((m) => m.node.getParentNode() === node).flatMap((m) => m.pieces.flatMap((p) => p.position));
    if (corners.length) {
      const at = (k: number) => corners.filter((_, i) => i % 3 === k);
      const [low, high] = [[0, 1, 2].map((k) => Math.min(...at(k))), [0, 1, 2].map((k) => Math.max(...at(k)))];
      const box = new Mesh(new BoxGeometry(high[0] - low[0], high[1] - low[1], high[2] - low[2]));
      box.position.set((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2).sub(object.position);
      object.add(box);
    }
    found[purpose].set(id, object);
  }
}
const field = new SpotField();
field.fill(readSpots(plan, FLOOR, rooms, found), readWalls(plan, FLOOR, 3.06, found));
const eyeAt = (x: number, z: number) => new Vector3(x, FLOOR + EYE, z);

test('every detail belongs to something on the plan, and every room but the hall has one', () => {
  assert.equal(new Set(details.map((d) => d.id)).size, details.length);
  for (const d of details) {
    assert.ok(rooms.has(d.room), d.id);
    const item = plan.items.find((i) => i.id === d.id);
    assert.ok(item ? item.room === d.room && !d.at : d.at, `${d.id} is furniture, or says where it is`);
    assert.ok(d.text.endsWith('.') && (!d.finish || d.finish.endsWith('.')), d.id);
  }
  assert.deepEqual(plan.rooms.filter((r) => !detailsIn(plan, r.id).length).map((r) => r.id), ['Hall']);
  for (const wanted of ['Master_Bed', 'Dressing_Wardrobe', 'Kitchen_Island', 'Kitchen_Refrigerator', 'MasterBath_Bath', 'Living_Windows', 'Balcony_Space']) {
    assert.ok(details.some((d) => d.id === wanted), `the brief asks for ${wanted}`);
  }
});

test('sizes come from the plan', () => {
  const size = (id: string) => sizeText(plan, details.find((d) => d.id === id)!);
  assert.equal(size('Master_Bed'), '2.2 × 1.9 m');
  assert.equal(size('Kitchen_Island'), '2.8 × 1.05 m');
  assert.equal(size('Living_Windows'), null);
  assert.equal(size('Balcony_Space'), `${Math.round(sizeOf([5.62, 7.57, 9.35, 9.12]))} m²`);
});

test('everything can be reached: there is a spot to stand where each marker shows, and clicking it opens that thing', () => {
  assert.equal(field.spots.length, details.length);
  const ground = grounds['home 0603'];
  for (const spot of field.spots) {
    let opened = false;
    for (let x = spot.marker.x - NEAR; x <= spot.marker.x + NEAR && !opened; x += 0.4) {
      for (let z = spot.marker.z - NEAR; z <= spot.marker.z + NEAR && !opened; z += 0.4) {
        const [sx, sz] = nearestClear(ground, x, z);
        if (Math.hypot(sx - x, sz - z) > 0.3) continue;
        const eye = eyeAt(sx, sz);
        if (!field.look(eye).includes(spot)) continue;
        opened = field.pick(eye, spot.marker.clone().sub(eye).normalize(), PIXEL) === spot;
      }
    }
    assert.ok(opened, spot.detail.id);
  }
});

test('nothing answers through a wall, from two thousand places', () => {
  const walls = solids(plan).filter((w) => w.kind === 'wall').map((w) => w.area);
  const random = createRng(7);
  let seen = 0;
  for (let i = 0; i < 2000; i++) {
    const [x, z] = nearestClear(grounds['the plan'], 5.7 + random() * 12, -7.3 + random() * 17);
    for (const { marker, detail } of field.look(eyeAt(x, z))) {
      seen += 1;
      // Walked in small steps, so this shares nothing with the way the website works it out.
      for (let t = 0.02; t < 0.98; t += 0.005) {
        const [px, pz] = [x + (marker.x - x) * t, z + (marker.z - z) * t];
        const wall = walls.find((w) => px > w[0] + 0.03 && px < w[2] - 0.03 && pz > w[1] + 0.03 && pz < w[3] - 0.03);
        assert.ok(!wall, `${detail.id} shows through a wall from ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
  }
  assert.ok(seen > 4000);
  const names = field.look(eyeAt(12, 3.5)).map((s) => s.detail.id);
  assert.ok(!names.some((id) => id.startsWith('Master')), 'the bed is behind the television wall');
  assert.ok(field.look(eyeAt(13.4, 2.4)).some((s) => s.detail.id === 'Master_Bed'));
});

test('furniture opens by itself, but a window only by its marker', () => {
  const eye = eyeAt(11, 7.2);
  field.look(eye);
  const towards = (x: number, y: number, z: number) => field.pick(eye, new Vector3(x, FLOOR + y, z).sub(eye).normalize(), PIXEL)?.detail.id ?? null;
  assert.equal(towards(9.9, 0.3, 9.4), 'Living_BaySeat');
  assert.equal(towards(12.2, 2.6, 10.08), null);
  const window = field.get('Living_Windows')!;
  assert.equal(towards(window.marker.x, window.marker.y - FLOOR, window.marker.z), 'Living_Windows');
});

test('each tour stop but the foyer and balconies shows something of its own room to open', () => {
  for (const { room, from } of tourOf(plan)) {
    const seen = field.look(eyeAt(...from)).filter((s) => s.detail.room === room);
    assert.ok(seen.length > 0 || room === 'Foyer', `${room} shows nothing`);
  }
});

test('of two markers close together, the one pointed at opens', () => {
  const field = new SpotField();
  const spot = (id: string, x: number, z: number) => ({ detail: { id, room: 'MasterBath', name: id, text: '' }, box: new Box3(new Vector3(x - 0.05, 1, z - 0.05), new Vector3(x + 0.05, 1.1, z + 0.05)), marker: new Vector3(x, 1.4, z) });
  field.fill([spot('near', 0, -1.5), spot('far', 0.09, -3)], []);
  const eye = new Vector3(0, 1.6, 0);
  assert.equal(field.look(eye).length, 2);
  for (const { detail, marker } of field.spots) assert.equal(field.pick(eye, marker.clone().sub(eye).normalize(), 0.003)?.detail.id, detail.id);
});
