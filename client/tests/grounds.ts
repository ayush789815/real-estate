import type { Node } from '@gltf-transform/core';
import { Matrix4, Vector3 } from 'three';
import { readSource } from '../pipeline/model/source.ts';
import { readRooms } from '../pipeline/rooms/source.ts';
import { testRoomFile } from '../pipeline/rooms/testRooms.ts';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { floorY } from '../src/data/building.ts';
import { makeGround, planEdges, planFloor, type Edge, type Ground } from '../src/three/interior/walk/collision.ts';
import { BODY_HEIGHTS, outline } from '../src/three/interior/walk/outline.ts';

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
export const raw: Record<string, Edge[]> = { 'the plan': planEdges(plan) };
for (const id of plan.homes) raw[`home ${id}`] = [...modelEdges(), ...facadeEdges(id)];
/** Metres to the nearest of these edges. */
export function gap(edges: readonly Edge[], x: number, z: number): number {
  let least = Infinity;
  for (const [x0, z0, x1, z1] of edges) {
    const [ux, uz] = [x1 - x0, z1 - z0];
    const t = Math.min(1, Math.max(0, ((x - x0) * ux + (z - z0) * uz) / (ux * ux + uz * uz || 1)));
    least = Math.min(least, Math.hypot(x - x0 - ux * t, z - z0 - uz * t));
  }
  return least;
}

export const grounds: Record<string, Ground> = { 'the plan': makeGround(planEdges(plan), floor) };
for (const id of plan.homes) grounds[`home ${id}`] = makeGround([...modelEdges(), ...facadeEdges(id)], floor);
