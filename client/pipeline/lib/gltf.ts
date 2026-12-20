import { Accessor, Document, NodeIO, type Material, type Mesh, type Node } from '@gltf-transform/core';
import {
  EXTMeshGPUInstancing,
  EXTTextureWebP,
  KHRDracoMeshCompression,
  KHRMaterialsIOR,
} from '@gltf-transform/extensions';
import { prune, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import type { PbrSet } from '../textures/index.ts';
import type { MaterialName, Part } from './mesher.ts';

export interface TextureLibrary {
  concrete: PbrSet;
  timber: PbrSet;
  paving: PbrSet;
  bronze: PbrSet;
  leaf: Buffer;
}

/**
 * Names a texture after its contents. The app keeps one copy of any texture
 * that appears in several models, and this is how it recognises them.
 */
export const sharedName = (name: string, image: Uint8Array): string =>
  `${name}#${createHash('sha1').update(image).digest('hex').slice(0, 10)}`;

/** Wraps a glTF document with this project's materials and node conventions. */
export class ModelWriter {
  readonly doc = new Document();
  private readonly materials = new Map<MaterialName, Material>();
  private readonly textures: TextureLibrary;
  private readonly root: Node;

  constructor(name: string, textures: TextureLibrary) {
    this.textures = textures;
    this.doc.createBuffer();
    this.doc.createExtension(EXTTextureWebP).setRequired(true);
    this.root = this.doc.createNode(name).setExtras({ placeholder: true, status: 'placeholder', generator: 'oriel-pipeline' });
    this.doc.createScene(name).addChild(this.root);
  }

  node(name: string, parent: Node = this.root, extras: Record<string, unknown> = {}): Node {
    const node = this.doc.createNode(name).setExtras(extras);
    parent.addChild(node);
    return node;
  }

  mesh(name: string, part: Part): Mesh {
    const buffer = this.doc.getRoot().listBuffers()[0];
    const attribute = (data: number[], type: 'VEC2' | 'VEC3') =>
      this.doc.createAccessor().setType(Accessor.Type[type]).setArray(new Float32Array(data)).setBuffer(buffer);
    const primitive = this.doc
      .createPrimitive()
      .setAttribute('POSITION', attribute(part.position, 'VEC3'))
      .setAttribute('NORMAL', attribute(part.normal, 'VEC3'))
      .setAttribute('TEXCOORD_0', attribute(part.uv, 'VEC2'))
      .setAttribute('COLOR_0', attribute(part.color, 'VEC3'))
      .setAttribute('_BAKE', attribute(part.bake, 'VEC3'))
      .setIndices(
        this.doc
          .createAccessor()
          .setType(Accessor.Type.SCALAR)
          .setArray(new Uint32Array(part.index))
          .setBuffer(buffer),
      )
      .setMaterial(this.material(part.tag.material));
    return this.doc.createMesh(name).addPrimitive(primitive);
  }

  instances(node: Node, items: { position: number[]; yaw: number; scale: number }[]): void {
    const buffer = this.doc.getRoot().listBuffers()[0];
    const array = (data: number[], type: 'VEC3' | 'VEC4') =>
      this.doc.createAccessor().setType(Accessor.Type[type]).setArray(new Float32Array(data)).setBuffer(buffer);
    const batch = this.doc
      .createExtension(EXTMeshGPUInstancing)
      .setRequired(true)
      .createInstancedMesh()
      .setAttribute('TRANSLATION', array(items.flatMap((i) => i.position), 'VEC3'))
      .setAttribute('ROTATION', array(items.flatMap((i) => [0, Math.sin(i.yaw / 2), 0, Math.cos(i.yaw / 2)]), 'VEC4'))
      .setAttribute('SCALE', array(items.flatMap((i) => [i.scale, i.scale, i.scale]), 'VEC3'));
    node.setExtension('EXT_mesh_gpu_instancing', batch);
  }

  private material(name: MaterialName): Material {
    const existing = this.materials.get(name);
    if (existing) return existing;
    const m = this.doc.createMaterial(name).setMetallicFactor(0).setRoughnessFactor(0.85);
    const { concrete, timber, paving, bronze, leaf } = this.textures;
    if (name === 'Concrete') this.pbr(m, 'concrete', concrete, 0.7);
    if (name === 'Timber') this.pbr(m, 'timber', timber, 0.8);
    if (name === 'Paving') this.pbr(m, 'paving', paving, 0.8);
    if (name === 'Terrain') m.setRoughnessFactor(1);
    if (name === 'Bark') m.setRoughnessFactor(0.95);
    if (name === 'Grass') m.setRoughnessFactor(0.9).setDoubleSided(true);
    if (name === 'Bronze') {
      this.pbr(m, 'bronze', bronze, 0.6);
      m.setBaseColorFactor([0.31, 0.2, 0.125, 1]).setMetallicFactor(1);
    }
    if (name === 'Glass') {
      m.setBaseColorFactor([0.045, 0.06, 0.06, 0.16])
        .setRoughnessFactor(0.03)
        .setAlphaMode('BLEND')
        .setDoubleSided(true)
        .setExtension('KHR_materials_ior', this.doc.createExtension(KHRMaterialsIOR).createIOR().setIOR(1.52));
    }
    if (name === 'Foliage') {
      m.setBaseColorTexture(this.texture('leaf', leaf)).setAlphaMode('MASK').setAlphaCutoff(0.45).setDoubleSided(true).setRoughnessFactor(0.7);
    }
    if (name === 'Interior') m.setDoubleSided(false).setRoughnessFactor(0.8);
    this.materials.set(name, m);
    return m;
  }

  private texture(name: string, image: Buffer) {
    return this.doc.createTexture(sharedName(name, image)).setImage(new Uint8Array(image)).setMimeType('image/webp');
  }

  private pbr(m: Material, name: string, set: PbrSet, normalScale: number): void {
    m.setRoughnessFactor(1)
      .setBaseColorTexture(this.texture(`${name}_color`, set.color))
      .setNormalTexture(this.texture(`${name}_normal`, set.normal))
      .setNormalScale(normalScale)
      .setMetallicRoughnessTexture(this.texture(`${name}_surface`, set.surface));
  }

  async write(path: string): Promise<{ bytes: number; triangles: number }> {
    const io = new NodeIO()
      .registerExtensions([KHRDracoMeshCompression, EXTMeshGPUInstancing, EXTTextureWebP, KHRMaterialsIOR])
      .registerDependencies({ 'draco3d.encoder': await draco3d.createEncoderModule() });
    await this.doc.transform(weld(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));
    let triangles = 0;
    for (const mesh of this.doc.getRoot().listMeshes()) {
      for (const p of mesh.listPrimitives()) triangles += (p.getIndices()?.getCount() ?? 0) / 3;
    }
    this.doc
      .createExtension(KHRDracoMeshCompression)
      .setRequired(true)
      .setEncoderOptions({
        method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
        encodeSpeed: 3,
        decodeSpeed: 5,
        quantizationBits: { POSITION: 15, NORMAL: 9, COLOR: 8, TEX_COORD: 15, GENERIC: 11 },
        quantizationVolume: 'mesh',
      });
    await io.write(path, this.doc);
    const { size } = await stat(path);
    const meshes = this.doc.getRoot().listMeshes().length;
    console.log(`  ${path.split('/').pop()}  ${(size / 1e6).toFixed(2)} MB, ${Math.round(triangles / 1000)}k triangles, ${meshes} meshes`);
    return { bytes: size, triangles };
  }
}
