import assert from 'node:assert/strict';
import { test } from 'node:test';
import { widestRoutes } from '../pipeline/plan/routes.ts';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { overlap, roomSize, sizeOf, type Rect } from '../src/data/apartments/plan.ts';
import { ALL_HOMES, orielSlot, orielSpan } from '../src/data/building.ts';
import { findHome } from '../src/data/homes.ts';

const CLASH = 1e-6;
const pairs = <T>(list: readonly T[]) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b] as const));
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`);

test('the plan claims exactly the homes whose shape it fits', () => {
  const shape = (id: string) => {
    const h = ALL_HOMES.find((home) => home.id === id)!;
    return [h.x0, h.x1, orielSlot(h)].join();
  };
  assert.deepEqual(plan.homes, ALL_HOMES.filter((h) => shape(h.id) === shape('0603')).map((h) => h.id));
  const bay = orielSpan(ALL_HOMES.find((h) => h.id === '0603')!);
  const living = plan.rooms.find((r) => r.id === 'Living')!.area[1];
  assert.ok(living[0] > bay[0] && living[2] < bay[1], 'the living room opens into the bay');
});

test('rooms and walls fill the home once, with no gaps or overlaps', () => {
  const home: Rect = [5.62, -7.35, 16.35, 7.43];
  const indoors = plan.rooms.filter((r) => !r.outside).flatMap((r) => r.area);
  const parts = [...indoors, ...plan.walls];
  for (const [a, b] of pairs(indoors)) assert.ok(overlap(a, b) < CLASH, `rooms overlap at ${a}`);
  for (const room of indoors) for (const wall of plan.walls) assert.ok(overlap(room, wall) < CLASH, `a wall stands in a room at ${wall}`);
  near(parts.reduce((sum, p) => sum + overlap(home, p), 0), sizeOf(home), 'floor area');
});

test('the rooms on the plan match what the website says about these homes', () => {
  const count = (pattern: RegExp) => plan.rooms.filter((r) => pattern.test(r.id)).length;
  for (const id of plan.homes) {
    assert.equal(findHome(id)?.bedrooms, count(/^(Master|Bedroom\d)$/));
    assert.equal(findHome(id)?.bathrooms, count(/Bath$/));
  }
});

test('everything stands inside its room without touching anything else', () => {
  for (const item of plan.items) {
    const room = plan.rooms.find((r) => r.id === item.room);
    assert.ok(room, `${item.id} is in a room that exists`);
    near(room.area.reduce((sum, r) => sum + overlap(r, item.area), 0), sizeOf(item.area), item.id);
  }
  for (const [a, b] of pairs(plan.items)) assert.ok(overlap(a.area, b.area) < CLASH, `${a.id} and ${b.id} overlap`);
  for (const list of [plan.items, plan.rooms, plan.doorways]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
});

test('doors open onto the rooms they join, and sliding doors have a wall to slide into', () => {
  for (const { id, gap: [x0, z0, x1, z1], rooms, kind, pocket } of plan.doorways) {
    const around: Rect = [x0 - 0.05, z0 - 0.05, x1 + 0.05, z1 + 0.05];
    for (const name of rooms.filter((r) => r !== 'Outside')) {
      assert.ok(plan.rooms.find((r) => r.id === name)!.area.some((r) => overlap(r, around) > 0), `${id} touches ${name}`);
    }
    assert.ok(Math.max(x1 - x0, z1 - z0) > 0.89, `${id} is at least 0.9 m wide`);
    const w = x1 - x0;
    if (kind === 'sliding') {
      const pane = plan.glass.find((g) => g[0] < x0 && g[2] > x1 && g[1] >= z0 && g[3] <= z1);
      assert.ok(pane && Math.max(x0 - pane[0], pane[2] - x1) >= w, `${id} has glass as wide as itself to slide behind`);
    }
    if (kind !== 'pocket') continue;
    const housing: Rect = pocket === 'west' ? [x0 - w, z0, x0, z1] : [x1, z0, x1 + w, z1];
    near(plan.walls.reduce((sum, wall) => sum + overlap(wall, housing), 0), sizeOf(housing), `wall beside ${id}`);
    for (const other of plan.doorways) assert.ok(overlap(other.gap, housing) < CLASH, `${id} slides across ${other.id}`);
  }
});

test('a visitor can walk from the front door to every room', () => {
  const routes = widestRoutes(plan);
  for (const room of plan.rooms) {
    assert.ok(roomSize(room) > 3, `${room.id} has a usable size`);
    assert.ok((routes.get(room.id) ?? 0) >= 0.8, `the way to ${room.id} is ${routes.get(room.id) ?? 0} m wide`);
  }
});
