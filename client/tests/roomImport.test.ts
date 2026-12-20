import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import type { Document, Node } from '@gltf-transform/core';
import { Matrix4, Vector3 } from 'three';
import sharp from 'sharp';
import { readSource } from '../pipeline/model/source.ts';
import { checkRoom } from '../pipeline/rooms/check.ts';
import { readRooms } from '../pipeline/rooms/source.ts';
import { testRoomFile } from '../pipeline/rooms/testRooms.ts';
import { lightRooms, writeRoom } from '../pipeline/rooms/write.ts';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';

/** A bedroom as an artist might build it: nested, turned, scaled, with linked copies and a picture on the bed. */
async function artistsRoom(): Promise<Document> {
  const doc = testRoomFile('master');
  const find = (name: string) => doc.getRoot().listNodes().find((n) => n.getName() === name)!;
  const picture = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#86705a' } }).png().toBuffer();
  const linen = doc
    .createMaterial('FAB_Linen')
    .setBaseColorTexture(doc.createTexture('Linen').setImage(new Uint8Array(picture)).setMimeType('image/png'))
    .setMetallicFactor(0)
    .setRoughnessFactor(0.83);
  const bed = find('Item_Master_Bed');
  const box = bed.listChildren()[0];
  box.getMesh()!.listPrimitives()[0].setMaterial(linen);
  const pillow = box.getMesh()!;
  const group = doc.createNode('Pillows').setTranslation([0, 0.6, 0]);
  for (const x of [-0.5, 0.5]) {
    group.addChild(
      doc.createNode(`Pillow_${x < 0 ? 'Left' : 'Right'}`).setMesh(pillow).setTranslation([x, 0, -0.7]).setRotation([0, 0.130526, 0, 0.991445]).setScale([0.3, 0.2, 0.2]),
    );
  }
  bed.addChild(group);
  // A forgotten lamp, camera and animation shouldn't reach the website.
  doc.createAnimation('Turntable');
  doc.getRoot().listScenes()[0].addChild(doc.createNode('Camera').setCamera(doc.createCamera('Camera').setType('perspective').setYFov(1).setZNear(0.1)));
  return doc;
}

/** Every object by its path, with where it stands and what it is made of. */
function describe(doc: Document) {
  const out = new Map<string, { matrix: number[]; corners: number; materials: string[]; box: number[] }>();
  const visit = (node: Node, path: string) => {
    const here = `${path}/${node.getName()}`;
    const primitives = node.getMesh()?.listPrimitives() ?? [];
    const world = new Matrix4().fromArray(node.getWorldMatrix());
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const p of primitives) {
      const position = p.getAttribute('POSITION')!;
      for (let i = 0; i < position.getCount(); i++) {
        const v = new Vector3().fromArray(position.getElement(i, [])).applyMatrix4(world).toArray();
        v.forEach((c, k) => {
          box[k] = Math.min(box[k], c);
          box[k + 3] = Math.max(box[k + 3], c);
        });
      }
    }
    out.set(here, {
      matrix: [...node.getTranslation(), ...node.getRotation(), ...node.getScale()],
      corners: primitives.reduce((sum, p) => sum + p.getIndices()!.getCount(), 0),
      materials: primitives.map((p) => p.getMaterial()!.getName()),
      box: primitives.length ? box : [],
    });
    for (const child of node.listChildren()) visit(child, here);
  };
  for (const node of doc.getRoot().listScenes()[0].listChildren()) visit(node, '');
  return out;
}

test('importing a room keeps names, hierarchy, place, scale, orientation and materials', async () => {
  const folder = await mkdtemp(`${tmpdir()}/rooms-`);
  try {
    const doc = await artistsRoom();
    const before = describe(doc);
    const source = readRooms(doc, plan);
    assert.deepEqual(checkRoom(doc, source, 'master', plan).filter((i) => i.level === 'error'), []);
    lightRooms([source]);
    await writeRoom(`${folder}/master.glb`, doc, source, { file: 'master', status: 'draft', revision: null });
    const written = await readSource(`${folder}/master.glb`);
    const after = describe(written);

    assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort());
    for (const [path, was] of before) {
      const is = after.get(path)!;
      was.matrix.forEach((v, i) => assert.ok(Math.abs(v - is.matrix[i]) < 1e-5, `${path} has moved`));
      was.box.forEach((v, i) => assert.ok(Math.abs(v - is.box[i]) < 0.002, `${path} has changed size`));
      assert.equal(is.corners, was.corners, `${path} has lost triangles`);
      assert.deepEqual(is.materials, was.materials, `${path} has another material`);
    }

    const root = written.getRoot();
    const linen = root.listMaterials().find((m) => m.getName() === 'FAB_Linen')!;
    assert.equal(linen.getRoughnessFactor(), 0.83);
    assert.ok(linen.getBaseColorTexture()!.getImage()!.byteLength > 0, 'the picture is still there');
    assert.equal(root.listMaterials().filter((m) => m.getName() === 'FAB_Linen').length, 1, 'shared, not copied');
    assert.deepEqual([root.listAnimations().length, root.listCameras().length], [0, 0]);
    const bed = root.listNodes().find((n) => n.getName() === 'Item_Master_Bed')!;
    assert.deepEqual([bed.getExtras().purpose, bed.getExtras().id], ['item', 'Master_Bed']);
    assert.equal(root.listScenes()[0].getExtras().status, 'draft');
    for (const mesh of root.listMeshes()) {
      for (const p of mesh.listPrimitives()) assert.ok(p.getAttribute('_BAKE'), `${mesh.getName()} has light`);
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
