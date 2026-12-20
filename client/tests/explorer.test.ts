import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orielSpan } from '../src/data/building.ts';
import { EXPLORER_FOV, viewOf } from '../src/data/explorerViews.ts';
import { HOMES, countAvailable, findHome, homesOn } from '../src/data/homes.ts';
import { CORNER_BAY } from '../src/data/apartments/cornerBay.ts';
import { FIRST_ROOM, insidePath, parseStay, planOf } from '../src/data/apartments/inside.ts';
import { roomSize } from '../src/data/apartments/plan.ts';
import { floorPath, homePath, parsePlace } from '../src/data/places.ts';

test('every home and floor has an address that leads back to it', () => {
  for (const home of HOMES) assert.deepEqual(parsePlace(homePath(home.id).split('/').at(-1)), { floor: home.floor, home });
  for (let floor = 1; floor <= 12; floor++) assert.equal(parsePlace(floorPath(floor).split('/').at(-1))?.floor, floor);
  assert.deepEqual(parsePlace(undefined), { floor: null, home: null });
});

test('addresses that lead nowhere are refused', () => {
  for (const wrong of ['floor-0', 'floor-13', 'floor-6x', 'floor-06', '0604', '1103', '603', 'constructor', '__proto__']) {
    assert.equal(parsePlace(wrong), null, wrong);
  }
});

test('there are thirty-four homes and their numbers add up', () => {
  assert.equal(HOMES.length, 34);
  assert.equal(new Set(HOMES.map((h) => h.id)).size, 34);
  assert.equal(countAvailable(HOMES) + HOMES.filter((h) => h.status === 'sold').length, 34);
  for (let floor = 1; floor <= 12; floor++) assert.equal(homesOn(floor).length, floor > 10 ? 2 : 3);
});

test('home facts follow from the building', () => {
  assert.deepEqual(findHome('0601')?.faces, ['south', 'west']);
  assert.deepEqual(findHome('0602')?.faces, ['south']);
  assert.deepEqual(findHome('0603')?.faces, ['south', 'east']);
  assert.equal(findHome('0603')?.area, 174);
  assert.deepEqual(HOMES.filter((h) => h.terrace > 0).map((h) => h.id), ['1101'], 'only the home beside the setback has a terrace');
  for (const home of HOMES) {
    const [a, b] = orielSpan(home);
    assert.ok(a > home.x0 && b < home.x1, `the bay of ${home.id} stays inside its home`);
  }
});

test('views keep the whole building in the picture on wide and narrow screens', () => {
  const half = Math.tan((EXPLORER_FOV * Math.PI) / 360);
  for (const aspect of [0.6, 0.9, 1.2, 1.8]) {
    for (const spread of [false, true]) {
      const { radius } = viewOf({ floor: null, home: null }, spread, aspect);
      assert.ok(radius * half * aspect * 2 >= 40, `wide enough at ${aspect}`);
      assert.ok(radius * half * 2 >= (spread ? 80 : 46), `tall enough at ${aspect}`);
    }
  }
});

test('balcony sizes agree with the approved plan', () => {
  const planned = CORNER_BAY.rooms.filter((r) => r.outside).reduce((sum, r) => sum + roomSize(r), 0);
  for (const id of CORNER_BAY.homes) assert.ok(Math.abs(findHome(id)!.balcony - planned) < 1, `${id}: ${findHome(id)!.balcony} and ${planned}`);
  assert.equal(findHome('0602')?.balcony, 12, 'a middle home has no corner');
  assert.ok(HOMES.every((h) => h.balcony > 10 && h.balcony < 22));
});

test('every room has an address that leads back to it', () => {
  const home = findHome('0603')!;
  for (const { id } of CORNER_BAY.rooms) {
    const [, , , mode, room] = insidePath('0603', id).split('/');
    assert.equal(mode, 'inside');
    assert.equal(parseStay(home, room)?.room, id);
  }
  assert.equal(insidePath('0603'), '/homes/0603/inside');
  assert.equal(insidePath('0603', 'MasterBath'), '/homes/0603/inside/master-bath');
  assert.equal(parseStay(home)?.room, FIRST_ROOM);
});

test('homes with another layout and rooms that do not exist cannot be entered', () => {
  assert.equal(parseStay(findHome('0601')!), null);
  assert.equal(planOf(findHome('0103')!), undefined);
  for (const wrong of ['cellar', 'MasterBath', '', 'constructor']) assert.equal(parseStay(findHome('0603')!, wrong), null, wrong);
});
