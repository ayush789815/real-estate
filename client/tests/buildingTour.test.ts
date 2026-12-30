import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABOUT } from '../src/data/about.ts';
import { BUILDING as B, ROOF_LEVEL, floorY, orielSpan } from '../src/data/building.ts';
import { BUILDING_SHOTS, PARTS_OF_BUILDING, SHARED_SHOTS, apartAt, buildingHour, riseOf, sharedHour } from '../src/data/buildingTour.ts';
import { DAY } from '../src/data/day.ts';
import { HOMES, homesOn } from '../src/data/homes.ts';
import { holdsOf } from '../src/data/passages.ts';

const steps = Array.from({ length: 201 }, (_, i) => i / 200);

test('the storeys rise without ever running into each other', () => {
  for (const apart of steps) {
    assert.equal(riseOf(0, apart), 0, 'the lobby stays on the ground');
    for (let storey = 1; storey <= ROOF_LEVEL; storey++) assert.ok(riseOf(storey, apart) >= riseOf(storey - 1, apart), `storey ${storey} at ${apart}`);
  }
  for (let storey = 1; storey <= ROOF_LEVEL; storey++) assert.ok(riseOf(storey, 1) > riseOf(storey - 1, 1) + 1, 'in the end there is air between all of them');
});

test('the building comes apart while the first words rest, and is whole again for the next', () => {
  const [floors, ...others] = holdsOf(PARTS_OF_BUILDING.map((p) => p.length));
  assert.equal(apartAt(0), 0);
  assert.ok(steps.some((p) => p < floors[1] && apartAt(p) === 1));
  for (const [from, to] of others) for (const p of steps.filter((s) => s >= from && s <= to)) assert.equal(apartAt(p), 0);
});

test('the words of a section rest one after the other, and the last ones to its end', () => {
  for (const lengths of [[1.6, 1.6, 1.6, 1.6], PARTS_OF_BUILDING.map((p) => p.length)]) {
    const holds = holdsOf(lengths);
    assert.equal(holds.at(-1)![1], 1);
    holds.forEach(([from, to], i) => assert.ok(from < to && (i === 0 || from > holds[i - 1][1])));
  }
});

test('the camera never passes through the building', () => {
  for (const shots of [BUILDING_SHOTS.landscape, BUILDING_SHOTS.portrait, SHARED_SHOTS.landscape, SHARED_SHOTS.portrait]) {
    assert.ok(shots.every((s, i) => i === 0 || s.at > shots[i - 1].at));
    for (const { position: [x, y, z] } of shots) assert.ok(y > 1 && (z > 12 || Math.abs(x) > 20 || y > floorY(ROOF_LEVEL) + 3), `${x}, ${y}, ${z}`);
  }
});

test('the shared places take over where the building leaves off', () => {
  for (const kind of ['landscape', 'portrait'] as const) assert.deepEqual({ ...SHARED_SHOTS[kind][0], at: 1 }, BUILDING_SHOTS[kind].at(-1));
  assert.equal(sharedHour(0), buildingHour(1));
  for (const p of steps) for (const hour of [buildingHour(p), sharedHour(p)]) assert.ok(hour >= DAY.start && hour <= DAY.end);
});

test('what is said about the building is so', () => {
  assert.equal(B.homesFloors, 12);
  for (let floor = 1; floor <= 12; floor++) assert.equal(homesOn(floor).length, floor >= 11 ? 2 : 3);
  for (const home of HOMES.filter((h) => h.floor < 10)) {
    const [a, b] = orielSpan(home);
    for (const above of homesOn(home.floor + 1)) {
      const [c, d] = orielSpan(above);
      assert.ok(Math.min(b, d) - Math.max(a, c) < 0.001, `${above.id} stands clear of ${home.id}`);
    }
  }
  const terrace = HOMES.filter((h) => h.terrace > 0);
  assert.ok(terrace.length === 1 && PARTS_OF_BUILDING.at(-1)!.text.includes(`${terrace[0].id}, ${terrace[0].terrace}`));
});

test('nothing about the development is made up: facts nobody gave us are not announced', () => {
  for (const name of ['Developer', 'Architect', 'Address', 'Completion']) {
    const fact = ABOUT.facts.find((f) => f.name === name)!;
    assert.ok(fact.value === null || !ABOUT.sample, name);
  }
});
