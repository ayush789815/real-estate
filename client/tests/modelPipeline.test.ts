import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Document } from '@gltf-transform/core';
import { KHRMaterialsTransmission } from '@gltf-transform/extensions';
import { ALL_HOMES, ROOF_LEVEL, floorY } from '../src/data/building.ts';
import { roleOf } from '../src/data/materialRoles.ts';
import { chooseModels, statusOf, type ModelSet } from '../src/data/modelSets.ts';
import { checkModel, type Part } from '../pipeline/model/check.ts';
import { bakeLight, switchOnTime, tessellate } from '../pipeline/model/light.ts';
import { collect, triangles, type Piece, type SourceLamp } from '../pipeline/model/source.ts';

// Material roles

test('roles come from prefixes, whatever Blender adds to the end', () => {
  assert.equal(roleOf('GLS_Clear_Laminated'), 'glass');
  assert.equal(roleOf('MTL_Bronze.001'), 'metal');
  assert.equal(roleOf('mtl_bronze'), 'metal');
  assert.equal(roleOf('VEG_Grass_Tall'), 'grass');
  assert.equal(roleOf('Glass'), 'glass', 'placeholder names still work');
  assert.equal(roleOf('Material.003'), 'unknown');
  assert.equal(roleOf('constructor'), 'unknown');
});

// Choosing a model set

const file = (url: string) => ({ url, bytes: 1, triangles: 1 });
const placeholder: ModelSet = { id: 'placeholder', status: 'placeholder', revision: null, files: { towerHero: file('p/tower'), towerExplorer: file('p/explorer'), site: file('p/site') } };
const production: ModelSet = { id: 'production', status: 'approved', revision: 'C', files: { towerHero: file('r/tower'), towerLow: file('r/low') } };
const draft: ModelSet = { id: 'draft', status: 'draft', revision: null, files: { towerHero: file('d/tower') } };

test('visitors get the production model once there is one, with the placeholder as backup', () => {
  assert.equal(chooseModels([placeholder]).tower.url, 'p/tower');
  assert.equal(chooseModels([placeholder]).tower.backup, null);
  const chosen = chooseModels([placeholder, production]);
  assert.equal(chosen.tower.url, 'r/tower');
  assert.equal(chosen.tower.backup?.url, 'p/tower');
  assert.equal(chosen.site.url, 'p/site', 'missing files come from the placeholder');
  assert.equal(chosen.explorer.url, 'p/explorer');
});

test('a draft is only shown when asked for', () => {
  assert.equal(chooseModels([draft, placeholder]).tower.url, 'p/tower');
  assert.equal(chooseModels([draft, placeholder], { requested: 'draft' }).tower.url, 'd/tower');
  assert.equal(chooseModels([placeholder], { requested: 'nonsense' }).tower.url, 'p/tower');
});

test('small screens get the reduced building when it exists', () => {
  assert.equal(chooseModels([placeholder, production], { compact: true }).tower.url, 'r/low');
  assert.equal(chooseModels([placeholder], { compact: true }).tower.url, 'p/tower');
});

test('a file that does not say it is approved is treated as a placeholder', () => {
  assert.equal(statusOf(undefined), 'placeholder');
  assert.equal(statusOf({ status: 'final' }), 'placeholder');
  assert.equal(statusOf({ status: 'approved' }), 'approved');
});

// Checks on delivered files

interface Faults {
  scale?: number;
  skipFloor?: number;
  renameUnit?: [string, string];
  material?: string;
  loose?: boolean;
}

/** A correct little model: one panel per home, on the right floors. Faults break one thing each. */
function delivery({ scale = 1, skipFloor, renameUnit, material = 'CON_Wall', loose }: Faults = {}): Document {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const position = doc.createAccessor().setType('VEC3').setBuffer(buffer);
  position.setArray(new Float32Array([-16, 0, 0, 16, 0, 0, 16, 3, 0, -16, 3, 0].map((v) => v * scale)));
  const index = doc.createAccessor().setType('SCALAR').setArray(new Uint16Array([0, 1, 2, 0, 2, 3])).setBuffer(buffer);
  const mesh = doc.createMesh().addPrimitive(doc.createPrimitive().setAttribute('POSITION', position).setIndices(index).setMaterial(doc.createMaterial(material).setMetallicFactor(0)));
  const scene = doc.createScene();
  for (let floor = 0; floor <= ROOF_LEVEL; floor++) {
    if (floor === skipFloor) continue;
    const name = floor === ROOF_LEVEL ? 'Roof' : `Floor_${String(floor).padStart(2, '0')}`;
    const parent = doc.createNode(name).setTranslation([0, floorY(floor) * scale, 0]);
    scene.addChild(parent);
    parent.addChild(doc.createNode(`Shell_${floor}`).setMesh(mesh));
    for (const home of ALL_HOMES.filter((h) => h.floor === floor)) {
      const id = `Unit_${home.id}`;
      parent.addChild(doc.createNode(renameUnit?.[0] === id ? renameUnit[1] : id));
    }
  }
  if (loose) scene.addChild(doc.createNode('Stray_Lamp_Post').setMesh(mesh));
  return doc;
}

const codes = (doc: Document, part: Part = 'tower') => checkModel(doc, collect(doc), part).map((i) => `${i.level}:${i.code}`);
const messages = (doc: Document) => checkModel(doc, collect(doc), 'tower').map((i) => i.message).join('\n');

test('a correct delivery passes without comment', () => {
  assert.deepEqual(checkModel(delivery(), collect(delivery()), 'tower'), []);
});

test('a model in centimetres is caught', () => {
  const doc = delivery({ scale: 100 });
  assert.ok(codes(doc).includes('error:scale'));
  assert.match(messages(doc), /metres/);
});

test('a missing floor is named', () => {
  const doc = delivery({ skipFloor: 5 });
  assert.ok(codes(doc).includes('error:floors'));
  assert.match(messages(doc), /Floor_05/);
});

test('misnamed and misplaced homes are named', () => {
  assert.match(messages(delivery({ renameUnit: ['Unit_0301', 'Unit_0301.001'] })), /Unit_0301\.001/);
  assert.match(messages(delivery({ renameUnit: ['Unit_0301', 'Unit_0904'] })), /Not directly inside the floor in their name: Unit_0904/);
});

test('geometry outside every floor is caught', () => {
  assert.match(messages(delivery({ loose: true })), /Stray_Lamp_Post/);
});

test('unknown materials and transmission are warnings, not stops', () => {
  const doc = delivery({ material: 'Material.003' });
  assert.deepEqual(codes(doc), ['warning:unknown-material']);
  const glass = delivery({ material: 'GLS_Clear' });
  glass.getRoot().listMaterials()[0].setExtension('KHR_materials_transmission', glass.createExtension(KHRMaterialsTransmission).createTransmission());
  assert.deepEqual(codes(glass), ['warning:unsupported']);
});

test('an over-budget site names the planting that causes it', () => {
  const doc = delivery();
  const grid = Array.from({ length: 20_000 * 3 }, (_, i) => i % 4);
  const mesh = doc.getRoot().listMeshes()[0];
  mesh.listPrimitives()[0].setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(grid)).setBuffer(doc.getRoot().listBuffers()[0]));
  const site = doc.createScene('Site');
  doc.getRoot().setDefaultScene(site);
  for (let i = 0; i < 60; i++) site.addChild(doc.createNode(`Oak.${String(i).padStart(3, '0')}`).setMesh(mesh));
  const issues = checkModel(doc, collect(doc, { instancing: true }), 'site');
  assert.match(issues.map((i) => i.message).join(), /1200k triangles.*Oak × 60/);
});

// Light

const panel = (over: Partial<Piece> = {}): Piece => ({
  name: 'panel', material: null, role: 'interior', floor: 1, unit: '0101', mask: null,
  position: [0, 0, 0, 6, 0, 0, 6, 0, -4, 0, 0, -4],
  normal: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  index: [0, 1, 2, 0, 2, 3],
  uv: [0, 0, 6, 0, 6, 4, 0, 4], lightUv: null, color: null,
  bake: [1, 0, 2, 1, 0, 2, 1, 0, 2, 1, 0, 2],
  ...over,
});

const area = (p: Piece) => {
  let sum = 0;
  for (let i = 0; i < p.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [p.position[p.index[i + k] * 3], p.position[p.index[i + k] * 3 + 2]]);
    const twice = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    assert.ok(twice < 0, 'triangles keep facing the same way');
    sum += Math.abs(twice) / 2;
  }
  return sum;
};

test('dividing a surface keeps its area and facing, and shortens every edge', () => {
  const fine = tessellate(panel(), 1);
  assert.ok(triangles([fine]) > 24);
  assert.ok(Math.abs(area(fine) - 24) < 1e-6);
  for (let i = 0; i < fine.index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [fine.index[i + k], fine.index[i + ((k + 1) % 3)]];
      assert.ok(Math.hypot(...[0, 1, 2].map((c) => fine.position[a * 3 + c] - fine.position[b * 3 + c])) <= 1 + 1e-6);
    }
  }
  assert.equal(panel().index.length, 6, 'the original is untouched');
});

const lamp = (over: Partial<SourceLamp>): SourceLamp => ({ name: 'l', unit: '0101', room: 'living', position: [1.5, 2.5, -2], power: 2, switchOn: 0.3, ...over });

test('each triangle switches on at one time, even between two rooms', () => {
  const floor = tessellate(panel(), 1);
  bakeLight([floor], [lamp({}), lamp({ room: 'bed', position: [4.5, 2.5, -2], switchOn: 0.7 })]);
  for (let i = 0; i < floor.index.length; i += 3) {
    const times = new Set([0, 1, 2].map((k) => floor.bake[floor.index[i + k] * 3 + 2]));
    assert.equal(times.size, 1);
  }
});

test('spots hidden from the lamp still switch on with their room', () => {
  const floor = tessellate(panel(), 1);
  // A table top hides part of the floor from the lamp above it.
  const table = panel({ name: 'table', position: [0.9, 1, -1.4, 2.1, 1, -1.4, 2.1, 1, -2.6, 0.9, 1, -2.6], uv: null });
  bakeLight([floor, table], [lamp({})]);
  for (let v = 0; v < floor.bake.length; v += 3) assert.equal(floor.bake[v + 2], 0.3);
});

test('rooms choose their own hour, the same one every time, and some stay dark', () => {
  const at = (unit: string, room: string) => switchOnTime({ unit, room, switchOn: null });
  assert.equal(at('0101', 'living'), at('0101', 'living'));
  const times = ALL_HOMES.flatMap((h) => ['living', 'bed', 'kitchen'].map((room) => at(h.id, room)));
  assert.ok(new Set(times).size > 60);
  const dark = times.filter((t) => t > 1).length / times.length;
  assert.ok(dark > 0.08 && dark < 0.28, `dark share was ${dark}`);
  assert.equal(switchOnTime({ unit: null, room: '', switchOn: null }), 0.02);
});
