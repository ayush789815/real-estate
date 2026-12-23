import { InstancedBufferAttribute, InstancedMesh, Matrix4, type Object3D } from 'three';

/** Fewest copies worth a group of their own, and the most groups one plant is split into. */
const SMALLEST = 60;
const MOST = 8;

interface Copy {
  index: number;
  x: number;
  z: number;
}

/** Halves the copies across their longer side until there are `groups` of them. */
function divide(copies: Copy[], groups: number): Copy[][] {
  if (groups <= 1) return [copies];
  const extent = (k: 'x' | 'z') => Math.max(...copies.map((c) => c[k])) - Math.min(...copies.map((c) => c[k]));
  const side = extent('x') > extent('z') ? 'x' : 'z';
  const sorted = [...copies].sort((a, b) => a[side] - b[side]);
  const half = Math.ceil(sorted.length / 2);
  return [...divide(sorted.slice(0, half), groups / 2), ...divide(sorted.slice(half), groups / 2)];
}

/**
 * Splits woods and meadows into groups that stand together. three.js skips what
 * is out of view, but only whole objects: as one object, every tree along the
 * shore is drawn whenever a single one of them is in the picture.
 */
export function clusterInstances(root: Object3D): void {
  const large: InstancedMesh[] = [];
  root.traverse((object) => {
    if (object instanceof InstancedMesh && object.count >= SMALLEST * 2 && !object.userData.clustered) large.push(object);
  });
  const matrix = new Matrix4();
  for (const mesh of large) {
    // Values of their own for each copy would have to be split as well.
    if (mesh.instanceColor || mesh.morphTexture || Object.values(mesh.geometry.attributes).some((a) => a instanceof InstancedBufferAttribute)) continue;
    const copies = Array.from({ length: mesh.count }, (_, index): Copy => {
      mesh.getMatrixAt(index, matrix);
      return { index, x: matrix.elements[12], z: matrix.elements[14] };
    });
    const groups = 2 ** Math.floor(Math.log2(Math.min(MOST, mesh.count / SMALLEST)));
    for (const group of divide(copies, groups)) {
      // Back in the order they were planted, which is a random one: thinning takes the last ones out evenly.
      group.sort((a, b) => a.index - b.index);
      const part = new InstancedMesh(mesh.geometry, mesh.material, group.length);
      group.forEach(({ index }, i) => {
        mesh.getMatrixAt(index, matrix);
        part.setMatrixAt(i, matrix);
      });
      part.name = mesh.name;
      part.position.copy(mesh.position);
      part.quaternion.copy(mesh.quaternion);
      part.scale.copy(mesh.scale);
      [part.castShadow, part.receiveShadow, part.layers.mask] = [mesh.castShadow, mesh.receiveShadow, mesh.layers.mask];
      Object.assign(part.userData, mesh.userData, { clustered: true });
      part.computeBoundingSphere();
      mesh.parent!.add(part);
    }
    mesh.removeFromParent();
    mesh.dispose();
  }
}

/** Draws only this share of the copies of every mesh that `thins`. */
export function thinInstances(root: Object3D, share: number, thins: (mesh: InstancedMesh) => boolean): void {
  root.traverse((object) => {
    if (object instanceof InstancedMesh && thins(object)) object.count = Math.ceil(object.instanceMatrix.count * share);
  });
}
