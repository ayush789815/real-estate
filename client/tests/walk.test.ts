import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Node } from '@gltf-transform/core';
import { Matrix4, Vector3 } from 'three';
import { readSource } from '../pipeline/model/source.ts';
import { readRooms } from '../pipeline/rooms/source.ts';
import { testRoomFile } from '../pipeline/rooms/testRooms.ts';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { floorY } from '../src/data/building.ts';
import { BODY, isClear, makeGround, nearestClear, planEdges, planFloor, rectEdges, walk, type Edge, type Ground } from '../src/three/interior/walk/collision.ts';
import { BODY_HEIGHTS, outline } from '../src/three/interior/walk/outline.ts';
import { route } from '../src/three/interior/walk/route.ts';

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// The same limits the website uses: from the plan, from the room model, and with each home's own façade.

const heights = (floor: number) => BODY_HEIGHTS.map((h) => floorY(floor) + h);

function modelEdges(): Edge[] {
  return readRooms(testRoomFile('shell'), plan)
    .meshes.filter((m) => m.purpose === 'collision' || m.purpose === 'door')
    .flatMap((m) => m.pieces.flatMap((p) => outline(p.position, p.index, heights(6))));
}

const tower = await readSource('public/models/placeholder/tower.explorer.glb');
function facadeEdges(home: string): Edge[] {
  const edges: Edge[] = [];
  const visit = (node: Node) => {
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      if (primitive.getMaterial()?.getName() !== 'Bronze') continue;
      const world = new Matrix4().fromArray(node.getWorldMatrix());
      const position = primitive.getAttribute('POSITION')!;
      const points: number[] = [];
      for (let i = 0; i < position.getCount(); i++) points.push(...new Vector3().fromArray(position.getElement(i, [])).applyMatrix4(world));
      edges.push(...outline(points, primitive.getIndices()?.getArray() ?? null, heights(Number(home.slice(0, 2)))));
    }
    node.listChildren().forEach(visit);
  };
  visit(tower.getRoot().listNodes().find((n) => n.getName() === `Unit_${home}`)!);
  return edges;
}

const floor = planFloor(plan);
/** Every edge as it was cut, to check the joined and indexed ones against. */
const raw: Record<string, Edge[]> = { 'the plan': planEdges(plan) };
for (const id of plan.homes) raw[`home ${id}`] = [...modelEdges(), ...facadeEdges(id)];
function gap(edges: readonly Edge[], x: number, z: number): number {
  let least = Infinity;
  for (const [x0, z0, x1, z1] of edges) {
    const [ux, uz] = [x1 - x0, z1 - z0];
    const t = Math.min(1, Math.max(0, ((x - x0) * ux + (z - z0) * uz) / (ux * ux + uz * uz || 1)));
    least = Math.min(least, Math.hypot(x - x0 - ux * t, z - z0 - uz * t));
  }
  return least;
}

const grounds: Record<string, Ground> = { 'the plan': makeGround(planEdges(plan), floor) };
for (const id of plan.homes) grounds[`home ${id}`] = makeGround([...modelEdges(), ...facadeEdges(id)], floor);

const roomAt = (x: number, z: number) => plan.rooms.find((r) => r.area.some((a) => x >= a[0] && x <= a[2] && z >= a[1] && z <= a[3]))?.id;

for (const [name, ground] of Object.entries(grounds)) {
  test(`${name}: 100,000 random steps never leave the rooms or touch anything`, () => {
    const rng = random(name.length * 7919);
    const seen = new Set<string>();
    for (const [n, view] of plan.views.entries()) {
      let [x, z] = view.from;
      assert.ok(isClear(ground, x, z), `${view.room}: the viewpoint is clear`);
      let heading = rng() * Math.PI * 2;
      const steps = Math.ceil(100_000 / plan.views.length);
      for (let i = 0; i < steps; i++) {
        if (rng() < 0.02) heading = rng() * Math.PI * 2;
        // Mostly ordinary frames at a fast walk, sometimes a long stall, sometimes an absurd jump.
        const length = rng() < 0.98 ? 2.2 * (0.004 + rng() * 0.03) : rng() * (rng() < 0.2 ? 60 : 0.5);
        [x, z] = walk(ground, x, z, Math.cos(heading) * length, Math.sin(heading) * length);
        if (!isClear(ground, x, z)) assert.fail(`walk ${n}, step ${i}: stood at ${x}, ${z}`);
        if (i % 20 === 0) assert.ok(gap(raw[name], x, z) > BODY - 0.002, `walk ${n}, step ${i}: too close at ${x}, ${z}`);
        const room = roomAt(x, z);
        if (room) seen.add(room);
      }
    }
    assert.equal(seen.size, plan.rooms.length, 'every room was walked in');
  });

  test(`${name}: routes lead from every room to every other, and can be walked`, () => {
    for (const from of plan.views) {
      for (const to of plan.views) {
        const corners = route(ground, from.from, to.from);
        assert.ok(corners, `${from.room} to ${to.room}`);
        let [x, z] = from.from;
        for (const [cx, cz] of corners) {
          for (let i = 0; i < 2000 && Math.hypot(cx - x, cz - z) > 0.02; i++) {
            const d = Math.hypot(cx - x, cz - z);
            const length = Math.min(d, 0.03);
            [x, z] = walk(ground, x, z, ((cx - x) / d) * length, ((cz - z) / d) * length);
          }
        }
        assert.ok(Math.hypot(x - to.from[0], z - to.from[1]) < 0.1, `${from.room} to ${to.room} ended at ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
  });
}

test('people slide along a wall instead of sticking to it', () => {
  const ground = makeGround(rectEdges([0, 0, 10, 0.1]), [[-5, -5, 15, 5]]);
  let [x, z] = [2, 1];
  for (let i = 0; i < 200; i++) [x, z] = walk(ground, x, z, 0.02, -0.02);
  assert.ok(Math.abs(x - 6) < 0.05, `went on along the wall to ${x}`);
  assert.ok(Math.abs(z - (0.1 + BODY)) < 1e-3, `kept clear of it at ${z}`);
});

test('nobody passes through a thin screen, however long a frame takes', () => {
  const ground = makeGround([[0, -5, 0, 5]], [[-5, -5, 5, 5]]);
  for (const length of [0.1, 1, 4, 90]) assert.ok(walk(ground, -1, 0, length, 0)[0] <= -BODY + 1e-3, `${length} m in one frame`);
  assert.deepEqual(walk(ground, -1, 0, NaN, 0), [-1, 0]);
  assert.deepEqual(walk(ground, -1, 0, 0, 0), [-1, 0]);
});

test('a route to something solid ends beside it, and there is none to somewhere out of reach', () => {
  const ground = grounds['the plan'];
  const sofa = route(ground, [6.7, -6.4], [9.2, 5.2])!.at(-1)!;
  assert.ok(isClear(ground, ...sofa) && Math.hypot(sofa[0] - 9.2, sofa[1] - 5.2) < 1.3);
  assert.equal(route(ground, [6.7, -6.4], [30, 30]), null);
});

test('someone placed too close to a wall is moved to the nearest clear spot', () => {
  const ground = grounds['the plan'];
  const spot = nearestClear(ground, 5.7, -5);
  assert.ok(isClear(ground, ...spot) && Math.hypot(spot[0] - 5.7, spot[1] + 5) < 0.25);
});
