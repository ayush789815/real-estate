import { Matrix4, Mesh, MeshStandardMaterial, Vector3, type BufferGeometry, type Object3D } from 'three';
import type { ApartmentPlan } from '@/data/apartments/plan';
import { floorY } from '@/data/building';
import type { Home } from '@/data/homes';
import { roleOf } from '@/data/materialRoles';
import type { RoomParts } from '../rooms/readRoom';
import { makeGround, planEdges, planFloor, type Edge, type Ground } from './collision';
import { BODY_HEIGHTS, outline } from './outline';

/** The outline of every mesh under an object, at body heights above a home's floor. */
function outlineOf(root: Object3D, heights: readonly number[], keep: (mesh: Mesh) => boolean = () => true): Edge[] {
  const edges: Edge[] = [];
  const matrix = new Matrix4();
  const point = new Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    if (!(object instanceof Mesh) || !keep(object)) return;
    const { attributes, index } = object.geometry as BufferGeometry;
    matrix.copy(object.matrixWorld);
    const points = new Float32Array(attributes.position.count * 3);
    for (let i = 0; i < attributes.position.count; i++) point.fromBufferAttribute(attributes.position, i).applyMatrix4(matrix).toArray(points, i * 3);
    edges.push(...outline(points, index?.array ?? null, heights));
  });
  return edges;
}

/**
 * Where a visitor may walk in a home. Limits come from the room model, or from
 * the floor plan if the model brings none. The building adds its own window
 * frames and screens, which differ from home to home and aren't on the plan.
 */
export function groundOf(plan: ApartmentPlan, home: Home, shell: RoomParts, tower: Object3D): Ground {
  const heights = BODY_HEIGHTS.map((h) => floorY(home.floor) + h);
  const limits = [...shell.collision.values()].flatMap((o) => outlineOf(o, heights));
  const edges = limits.length ? [...limits, ...[...shell.door.values()].flatMap((o) => outlineOf(o, heights))] : planEdges(plan);

  const isMetal = (mesh: Mesh) => mesh.material instanceof MeshStandardMaterial && roleOf(mesh.material.name) === 'metal';
  tower.traverse((object) => {
    if ((object.userData as { unit?: string }).unit === home.id && object.parent?.userData.unit !== home.id) edges.push(...outlineOf(object, heights, isMetal));
  });
  return makeGround(edges, planFloor(plan));
}
