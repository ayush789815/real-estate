/**
 * Writes the placeholder the way an artist would deliver a real model: their
 * own material names, floors and homes as Empties, lamps as Empties, no baked
 * light and no compression. Importing it and comparing the result with today's
 * hero proves the import pipeline end to end.
 *
 *   npm run model:proof
 */
import { Accessor, Document, NodeIO, type Material, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { copyToDocument } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ALL_HOMES, ROOF_LEVEL, floorY } from '../src/data/building.ts';
import { buildTower } from './geometry/tower.ts';
import { Mesher, type MaterialName } from './lib/mesher.ts';

const ARTIST_NAMES: Partial<Record<MaterialName, string>> = {
  Concrete: 'CON_Facade_Board',
  Bronze: 'MTL_Bronze_Dark.001',
  Glass: 'GLS_Clear',
  Timber: 'TIM_Cedar',
  Interior: 'INT_Finishes',
  Lamp: 'LMP_Shade',
  Foliage: 'VEG_Shrub',
};
/** Metres covered by each texture, as in build.ts. */
const TILE: Partial<Record<MaterialName, number>> = { Concrete: 2.4, Timber: 1.2, Bronze: 2.2 };

const folder = fileURLToPath(new URL('../.cache/roundtrip/', import.meta.url));
const placeholder = fileURLToPath(new URL('../public/models/placeholder/tower.hero.glb', import.meta.url));

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
const finished = await io.read(placeholder);
const doc = new Document();
const buffer = doc.createBuffer();
const copies = copyToDocument(doc, finished, finished.getRoot().listMaterials());
const materials = new Map<string, Material>(finished.getRoot().listMaterials().map((m) => [m.getName(), copies.get(m) as Material]));
materials.set('Lamp', doc.createMaterial().setRoughnessFactor(0.8).setMetallicFactor(0));
for (const [name, material] of materials) material.setName(ARTIST_NAMES[name as MaterialName] ?? name);
// Artists deliver PNG, not the site's WebP.
for (const texture of doc.getRoot().listTextures()) {
  texture.setName(texture.getName().split('#')[0]).setMimeType('image/png').setImage(new Uint8Array(await sharp(texture.getImage()!).png().toBuffer()));
}
for (const extension of doc.getRoot().listExtensionsUsed()) {
  if (extension.extensionName !== 'KHR_materials_ior') extension.dispose();
}

const mesher = new Mesher(true);
buildTower(mesher);

const tower = doc.createNode('Tower');
doc.createScene('Scene').addChild(tower);
const floors = Array.from({ length: ROOF_LEVEL + 1 }, (_, floor) => {
  const node = doc.createNode(floor === ROOF_LEVEL ? 'Roof' : `Floor_${String(floor).padStart(2, '0')}`).setTranslation([0, floorY(floor), 0]);
  tower.addChild(node);
  return node;
});
const homes = new Map<string, Node>();
for (const home of ALL_HOMES) {
  const node = doc.createNode(`Unit_${home.id}`);
  floors[home.floor].addChild(node);
  homes.set(home.id, node);
}

const attribute = (data: number[], type: 'VEC2' | 'VEC3') =>
  doc.createAccessor().setType(Accessor.Type[type]).setArray(new Float32Array(data)).setBuffer(buffer);
for (const part of mesher.parts) {
  const { floor = 0, home, material } = part.tag;
  const parent = home ? homes.get(home)! : floors[floor];
  const tile = TILE[material] ?? 1;
  const primitive = doc
    .createPrimitive()
    .setAttribute('POSITION', attribute(part.position.map((v, i) => (i % 3 === 1 ? v - floorY(floor) : v)), 'VEC3'))
    .setAttribute('NORMAL', attribute(part.normal, 'VEC3'))
    .setAttribute('TEXCOORD_0', attribute(part.uv.map((v) => v / tile), 'VEC2'))
    .setAttribute('COLOR_0', attribute(part.color, 'VEC3'))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(part.index)).setBuffer(buffer))
    .setMaterial(materials.get(material)!);
  const name = `${parent.getName()}_${material}`;
  parent.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)));
}
for (const [i, lamp] of mesher.lamps.entries()) {
  const parent = lamp.home ? homes.get(lamp.home)! : floors[lamp.floor];
  const [x, y, z] = lamp.at;
  parent.addChild(
    doc
      .createNode(`${parent.getName()}_Lamp_${lamp.room}_${i}`)
      .setTranslation([x, y - floorY(lamp.floor), z])
      // Fixing the hour makes the comparison fair; an artist would leave it out.
      .setExtras({ power: lamp.power, switchOn: lamp.threshold }),
  );
}

await mkdir(folder, { recursive: true });
await io.write(`${folder}tower.glb`, doc);
console.log(`Wrote an artist-style copy of the placeholder: ${mesher.lamps.length} lamps, ${mesher.parts.length} parts`);
