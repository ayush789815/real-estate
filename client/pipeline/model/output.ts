import { Accessor, Document, NodeIO, type Material, type Node, type Texture } from '@gltf-transform/core';
import {
  ALL_EXTENSIONS,
  EXTMeshGPUInstancing,
  EXTTextureWebP,
  KHRDracoMeshCompression,
  KHRMaterialsIOR,
} from '@gltf-transform/extensions';
import { compressTexture, copyToDocument, listTextureSlots, prune, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { stat } from 'node:fs/promises';
import sharp from 'sharp';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { Quaternion, Vector3 } from 'three';
import type { MaterialRole } from '../../src/data/materialRoles.ts';
import type { ModelStatus } from '../../src/data/modelSets.ts';
import { sharedName } from '../lib/gltf.ts';
import type { Piece, Repeated } from './source.ts';

export type Grouping = 'material' | 'home';

interface Options {
  title: string;
  status: ModelStatus;
  revision: string | null;
  /** `material` merges everything alike, for the fewest draw calls; `home` keeps floors and homes apart. */
  grouping: Grouping;
  /** Largest texture, in pixels, by what it is used on. */
  textureSize: (role: MaterialRole) => number;
  masks?: ReadonlyMap<string, Uint8Array>;
  repeated?: Repeated[];
}

/** Concrete and bronze fill the close views; everything else can be smaller. */
export const DESKTOP_TEXTURES = (role: MaterialRole): number => (role === 'concrete' || role === 'metal' ? 2048 : 1024);
export const PHONE_TEXTURES = (): number => 1024;

/** Joins pieces that share a material (and mask) into one. */
function merge(pieces: Piece[]): Piece {
  const [first] = pieces;
  const has = { uv: pieces.some((p) => p.uv), lightUv: pieces.some((p) => p.lightUv && p.mask), color: pieces.some((p) => p.color) };
  const out: Piece = {
    ...first,
    position: [],
    normal: [],
    index: [],
    bake: [],
    uv: has.uv ? [] : null,
    lightUv: has.lightUv ? [] : null,
    color: has.color ? [] : null,
  };
  const push = (target: number[], source: number[]) => {
    for (const value of source) target.push(value);
  };
  for (const piece of pieces) {
    const base = out.position.length / 3;
    const count = piece.position.length / 3;
    push(out.position, piece.position);
    push(out.normal, piece.normal);
    push(out.bake, piece.bake);
    if (out.uv) push(out.uv, piece.uv ?? new Array<number>(count * 2).fill(0));
    if (out.lightUv) push(out.lightUv, piece.lightUv ?? new Array<number>(count * 2).fill(0));
    if (out.color) push(out.color, piece.color ?? new Array<number>(count * 3).fill(1));
    for (const i of piece.index) out.index.push(base + i);
  }
  return out;
}

function groupBy<T>(items: readonly T[], key: (item: T) => unknown): T[][] {
  const groups = new Map<unknown, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = groups.get(k);
    if (group) group.push(item);
    else groups.set(k, [item]);
  }
  return [...groups.values()];
}

/** Removes detail too small to see from a phone's distance, within `error` metres. */
export async function simplify(pieces: Piece[], error: number): Promise<Piece[]> {
  await MeshoptSimplifier.ready;
  return pieces.map((piece) => {
    if (piece.role === 'leaf' || piece.role === 'grass' || piece.role === 'glass') return piece;
    const [index] = MeshoptSimplifier.simplify(new Uint32Array(piece.index), new Float32Array(piece.position), 3, 0, error, ['ErrorAbsolute', 'Prune']);
    return { ...piece, index: Array.from(index) };
  }).filter((piece) => piece.index.length > 0);
}

/** Writes a GLB the app can load, and returns its size. */
export async function writeModel(path: string, source: Document, pieces: Piece[], options: Options): Promise<{ bytes: number; triangles: number }> {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const extras = { status: options.status, placeholder: options.status === 'placeholder', revision: options.revision, generator: 'oriel-import' };
  const root = doc.createNode(options.title).setExtras(extras);
  doc.createScene(options.title).addChild(root);

  const used = new Set([...pieces, ...(options.repeated ?? []).flatMap((r) => r.pieces)].map((p) => p.material).filter((m) => m !== null));
  const copies = copyToDocument(doc, source, [...used]);
  const roles = new Map<Material, MaterialRole>();
  const maskTextures = new Map<string, Texture>();
  const variants = new Map<string, Material>();
  const plain = doc.createMaterial('Unassigned').setRoughnessFactor(0.85).setMetallicFactor(0);

  const materialFor = (piece: Piece): Material => {
    const base = (piece.material && (copies.get(piece.material) as Material | undefined)) ?? plain;
    if (!roles.has(base)) {
      roles.set(base, piece.role);
      tidyMaterial(doc, base, piece.role);
    }
    const image = piece.mask && piece.role !== 'lamp' && piece.role !== 'glass' ? options.masks?.get(piece.mask) : undefined;
    if (!piece.mask || !image) return base;
    const key = `${base.getName()}@${piece.mask}`;
    let variant = variants.get(key);
    if (!variant) {
      let texture = maskTextures.get(piece.mask);
      if (!texture) {
        texture = doc.createTexture(`light_${piece.mask}`).setImage(image).setMimeType('image/png');
        maskTextures.set(piece.mask, texture);
      }
      variant = base.clone().setName(key).setOcclusionTexture(texture);
      variant.getOcclusionTextureInfo()!.setTexCoord(1);
      variants.set(key, variant);
    }
    return variant;
  };

  const meshFor = (name: string, piece: Piece) => {
    const attribute = (data: number[], type: 'VEC2' | 'VEC3') =>
      doc.createAccessor().setType(Accessor.Type[type]).setArray(new Float32Array(data)).setBuffer(buffer);
    const primitive = doc
      .createPrimitive()
      .setAttribute('POSITION', attribute(piece.position, 'VEC3'))
      .setAttribute('NORMAL', attribute(piece.normal, 'VEC3'))
      .setAttribute('_BAKE', attribute(piece.bake, 'VEC3'))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(piece.index)).setBuffer(buffer))
      .setMaterial(materialFor(piece));
    if (piece.uv) primitive.setAttribute('TEXCOORD_0', attribute(piece.uv, 'VEC2'));
    if (piece.lightUv) primitive.setAttribute('TEXCOORD_1', attribute(piece.lightUv, 'VEC2'));
    if (piece.color) primitive.setAttribute('COLOR_0', attribute(piece.color, 'VEC3'));
    return doc.createMesh(name).addPrimitive(primitive);
  };

  const add = (name: string, parent: Node, piece: Piece): Node => {
    const node = doc.createNode(name).setMesh(meshFor(name, piece));
    parent.addChild(node);
    return node;
  };

  const look = (p: Piece) => `${p.material?.getName() ?? ''}|${p.role}|${p.mask ?? ''}`;
  if (options.grouping === 'material') {
    for (const group of groupBy(pieces, look)) add(`${options.title}_${group[0].material?.getName() || 'Unassigned'}`, root, merge(group));
  } else {
    const top = Math.max(...pieces.map((p) => p.floor ?? 0));
    const floors = groupBy(pieces, (p) => p.floor).sort((a, b) => (a[0].floor ?? 0) - (b[0].floor ?? 0));
    for (const onFloor of floors) {
      const floor = onFloor[0].floor ?? 0;
      const name = floor === top ? 'Roof' : `Floor_${String(floor).padStart(2, '0')}`;
      const parent = doc.createNode(name).setExtras({ floor });
      root.addChild(parent);
      for (const home of groupBy(onFloor, (p) => p.unit)) {
        const { unit } = home[0];
        const owner = unit ? doc.createNode(`Unit_${unit}`).setExtras({ floor, unit }) : parent;
        if (unit) parent.addChild(owner);
        for (const group of groupBy(home, look)) add(`${owner.getName()}_${group[0].material?.getName() || 'Unassigned'}`, owner, merge(group));
      }
    }
  }

  for (const item of options.repeated ?? []) {
    const batch = doc.createExtension(EXTMeshGPUInstancing).setRequired(true).createInstancedMesh();
    const translation: number[] = [];
    const rotation: number[] = [];
    const scale: number[] = [];
    const [t, r, s] = [new Vector3(), new Quaternion(), new Vector3()];
    for (const matrix of item.matrices) {
      matrix.decompose(t, r, s);
      translation.push(...t.toArray());
      rotation.push(...r.toArray());
      scale.push(...s.toArray());
    }
    const array = (data: number[], type: 'VEC3' | 'VEC4') =>
      doc.createAccessor().setType(Accessor.Type[type]).setArray(new Float32Array(data)).setBuffer(buffer);
    batch.setAttribute('TRANSLATION', array(translation, 'VEC3')).setAttribute('ROTATION', array(rotation, 'VEC4')).setAttribute('SCALE', array(scale, 'VEC3'));
    for (const piece of item.pieces) {
      add(`${item.name}_${piece.material?.getName() ?? 'Unassigned'}`, root, piece).setExtension('EXT_mesh_gpu_instancing', batch);
    }
  }

  await fitTextures(doc, roles, options.textureSize);
  await doc.transform(weld(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));

  let triangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const p of mesh.listPrimitives()) triangles += (p.getIndices()?.getCount() ?? 0) / 3;
  }
  doc
    .createExtension(KHRDracoMeshCompression)
    .setRequired(true)
    .setEncoderOptions({
      method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
      encodeSpeed: 3,
      decodeSpeed: 5,
      quantizationBits: { POSITION: 15, NORMAL: 9, COLOR: 8, TEX_COORD: 15, GENERIC: 11 },
      quantizationVolume: 'mesh',
    });
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule() });
  await io.write(path, doc);
  return { bytes: (await stat(path)).size, triangles };
}

/** Records the role for the app and settles the few settings its shaders rely on. Colours and roughness are the artist's. */
export function tidyMaterial(doc: Document, material: Material, role: MaterialRole): void {
  material.setExtras({ ...material.getExtras(), role });
  for (const extension of material.listExtensions()) {
    if (extension.extensionName !== 'KHR_materials_ior') material.setExtension(extension.extensionName, null);
  }
  if (role === 'glass') {
    material.setAlphaMode('BLEND').setDoubleSided(true).setMetallicFactor(0);
    // Glass exported with transmission arrives fully opaque.
    if (material.getAlpha() > 0.6) material.setAlpha(0.16);
    if (!material.getExtension('KHR_materials_ior')) {
      material.setExtension('KHR_materials_ior', doc.createExtension(KHRMaterialsIOR).createIOR().setIOR(1.52));
    }
  } else if (role === 'leaf' || role === 'grass') {
    material.setDoubleSided(true);
    if (material.getAlphaMode() === 'BLEND') material.setAlphaMode('MASK').setAlphaCutoff(0.45);
  }
  // The light mask takes this slot; an artist's own occlusion map would be read as one.
  material.setOcclusionTexture(null);
}

export async function fitTextures(doc: Document, roles: ReadonlyMap<Material, MaterialRole>, sizeFor: Options['textureSize']): Promise<void> {
  doc.createExtension(EXTTextureWebP).setRequired(true);
  for (const texture of doc.getRoot().listTextures()) {
    const slots = listTextureSlots(texture);
    if (!slots.length) continue;
    const owners = texture.listParents().filter((p): p is Material => p.propertyType === 'Material');
    const limit = slots.includes('occlusionTexture') ? 2048 : Math.max(...owners.map((m) => sizeFor(roles.get(m) ?? 'unknown')));
    const [w, h] = texture.getSize() ?? [limit, limit];
    const fits = w <= limit && h <= limit;
    if (!fits || texture.getMimeType() !== 'image/webp') {
      const precise = slots.includes('normalTexture') || slots.includes('occlusionTexture');
      await compressTexture(texture, {
        encoder: sharp,
        targetFormat: 'webp',
        quality: precise ? 92 : 82,
        effort: 80,
        ...(fits ? {} : { resize: [limit, limit] as [number, number] }),
      });
    }
    texture.setName(sharedName(texture.getName() || slots[0], texture.getImage()!)).setURI('');
  }
}
