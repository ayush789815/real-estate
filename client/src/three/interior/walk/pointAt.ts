import { Mesh, MeshStandardMaterial, Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three';
import { roleOf } from '@/data/materialRoles';

const caster = new Raycaster();
caster.layers.enableAll();
const spot = new Vector2();
const normal = new Vector3();

/**
 * The place in the home someone pointed at, from above: the spot on the floor,
 * or the foot of the wall or furniture in the way. Looks through glass. Null
 * for the ceiling and for anything that isn't there. `x` and `y` run from 0 to
 * 1 across the view.
 */
export function pointAt(camera: Camera, x: number, y: number, scene: readonly Object3D[]): [number, number] | null {
  const solid: Object3D[] = [];
  for (const root of scene) {
    root.traverseVisible((object) => {
      if (object instanceof Mesh && object.material instanceof MeshStandardMaterial && roleOf(object.material.name) !== 'glass') solid.push(object);
    });
  }
  caster.setFromCamera(spot.set(x * 2 - 1, 1 - y * 2), camera);
  caster.far = 25;
  const [hit] = caster.intersectObjects(solid, false);
  if (!hit?.face) return null;
  normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
  return normal.y < -0.5 ? null : [hit.point.x, hit.point.z];
}
