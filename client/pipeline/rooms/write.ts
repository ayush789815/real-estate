import { Accessor, Logger, NodeIO, type Document, type Material } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { prune, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { MaterialRole } from '../../src/data/materialRoles.ts';
import type { ModelStatus } from '../../src/data/modelSets.ts';
import type { RoomFileId } from '../../src/data/apartments/roomFiles.ts';
import { bakeLight } from '../model/light.ts';
import { fitTextures, tidyMaterial } from '../model/output.ts';
import type { RoomSource } from './source.ts';

/** Stone and timber are looked at from half a metre away. */
const TEXTURES = (role: MaterialRole): number => (role === 'stone' || role === 'timber' || role === 'fabric' ? 2048 : 1024);
/** Light that reaches a room's darkest corner off its own walls, which the simple calculation leaves out. */
const BOUNCE = 0.3;

/** Works out simple light for rooms that came without light maps. Give it all of them together, so they shade each other. */
export function lightRooms(sources: readonly RoomSource[]): void {
  const visible = sources.flatMap((s) => s.meshes.filter((m) => m.purpose !== 'collision'));
  bakeLight(visible.flatMap((m) => m.pieces), sources.flatMap((s) => s.lamps), { withGround: false });
}

interface Options {
  file: RoomFileId;
  status: ModelStatus;
  revision: string | null;
}

/**
 * Writes a room for the website. Unlike the building, nothing is merged or
 * moved: every object keeps its name, parent, position and scale.
 */
export async function writeRoom(path: string, document: Document, source: RoomSource, options: Options): Promise<{ bytes: number; triangles: number; hash: string }> {
  const root = document.getRoot();
  for (const animation of root.listAnimations()) animation.dispose();
  for (const camera of root.listCameras()) camera.dispose();

  // three.js renames nodes it finds twice, so the website reads these instead.
  for (const { node, purpose, id } of source.named) node.setExtras({ ...node.getExtras(), purpose, id });
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  scene.setExtras({ status: options.status, revision: options.revision, file: options.file, generator: 'oriel-rooms' });

  const roles = new Map<Material, MaterialRole>();
  for (const { material, role } of source.meshes.flatMap((m) => m.pieces)) {
    if (!material || roles.has(material)) continue;
    roles.set(material, role);
    tidyMaterial(document, material, role);
  }

  const buffer = root.listBuffers()[0] ?? document.createBuffer();
  for (const { node, pieces, purpose } of source.meshes) {
    if (purpose === 'collision') continue;
    // Copies of one mesh stand in different light, so each needs its own.
    const mesh = node.getMesh()!;
    const own = mesh.clone();
    for (const primitive of mesh.listPrimitives()) own.removePrimitive(primitive);
    const drawn = mesh.listPrimitives().filter((p) => p.getMode() === 4);
    drawn.forEach((primitive, i) => {
      const count = primitive.getAttribute('POSITION')!.getCount();
      // The calculation may add corners at the end; these are the original ones.
      const bake = new Float32Array(pieces[i].bake.slice(0, count * 3));
      for (let v = 0; v < count; v++) {
        bake[v * 3] = BOUNCE + (1 - BOUNCE) * bake[v * 3];
        bake[v * 3 + 2] = 0.02;
      }
      own.addPrimitive(primitive.clone().setAttribute('_BAKE', document.createAccessor().setType(Accessor.Type.VEC3).setArray(bake).setBuffer(buffer)));
    });
    node.setMesh(own);
  }

  await fitTextures(document, roles, TEXTURES);
  document.setLogger(new Logger(Logger.Verbosity.WARN));
  await document.transform(weld(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));
  const triangles = source.meshes.filter((m) => m.purpose !== 'collision').reduce((sum, m) => sum + m.pieces.reduce((n, p) => n + p.index.length / 3, 0), 0);
  // Lights and other leftovers would otherwise be listed as needed by the file.
  for (const extension of root.listExtensionsUsed()) {
    if (!['EXT_texture_webp', 'KHR_materials_ior'].includes(extension.extensionName)) extension.dispose();
  }
  document
    .createExtension(KHRDracoMeshCompression)
    .setRequired(true)
    .setEncoderOptions({
      method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
      encodeSpeed: 3,
      decodeSpeed: 5,
      quantizationBits: { POSITION: 14, NORMAL: 10, COLOR: 8, TEX_COORD: 14, GENERIC: 11 },
      quantizationVolume: 'mesh',
    });
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule() });
  await io.write(path, document);
  const written = await readFile(path);
  return { bytes: written.byteLength, triangles, hash: createHash('sha1').update(written).digest('hex').slice(0, 8) };
}
