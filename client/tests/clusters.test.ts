import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial, type Object3D } from 'three';
import { clusterInstances, thinInstances } from '../src/three/core/clusters.ts';

function wood(count: number): Group {
  const root = new Group();
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({ name: 'Bark' }), count);
  mesh.name = 'Trees';
  mesh.layers.set(1);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new Matrix4().makeTranslation((i * 37) % 400, 0, (i * 53) % 90));
  root.add(mesh);
  return root;
}
const parts = (root: Object3D) => root.children as InstancedMesh[];
const places = (root: Object3D) =>
  parts(root)
    .flatMap((mesh) => Array.from({ length: mesh.instanceMatrix.count }, (_, i) => [...mesh.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15)].join()))
    .sort();

test('a wood is split into groups that stand together, without losing a tree', () => {
  const root = wood(620);
  const before = places(root);
  clusterInstances(root);
  assert.equal(parts(root).length, 8);
  assert.deepEqual(places(root), before);
  for (const mesh of parts(root)) {
    assert.ok(mesh.boundingSphere!.radius < 110, 'groups are small enough to be left out of view');
    assert.equal(mesh.layers.mask, 2);
  }
});

test('splitting again, or splitting a few plants, changes nothing', () => {
  const root = wood(1100);
  clusterInstances(root);
  const groups = [...parts(root)];
  clusterInstances(root);
  assert.deepEqual(parts(root), groups);
  const few = wood(40);
  clusterInstances(few);
  assert.equal(parts(few).length, 1);
});

test('thinning is even, and can be undone', () => {
  const root = wood(620);
  clusterInstances(root);
  const drawn = () => parts(root).reduce((sum, mesh) => sum + mesh.count, 0);
  thinInstances(root, 0.5, () => true);
  assert.ok(drawn() >= 310 && drawn() <= 318);
  thinInstances(root, 1, () => true);
  assert.equal(drawn(), 620);
});
