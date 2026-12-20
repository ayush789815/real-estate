import { NodeIO, type Document, type Material, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { Matrix3, Matrix4, Vector3 } from 'three';
import { roleOf, type MaterialRole } from '../../src/data/materialRoles.ts';
import type { BakeSurface } from '../lib/occlusion.ts';

/** One mesh primitive from the artist's file, in world metres and tagged with where it belongs. */
export interface Piece extends BakeSurface {
  name: string;
  material: Material | null;
  role: MaterialRole;
  /** 0 is the ground floor; the roof is one above the last storey. Null when it sits outside every floor. */
  floor: number | null;
  unit: string | null;
  /** Which light mask covers this object, from its `mask` property. */
  mask: string | null;
  uv: number[] | null;
  lightUv: number[] | null;
  color: number[] | null;
}

export interface SourceLamp {
  name: string;
  unit: string | null;
  room: string;
  position: [number, number, number];
  power: number;
  /** 0..1 through the evening. Null lets the importer choose. */
  switchOn: number | null;
}

/** A plant or fitting repeated often enough to be drawn as instances. */
export interface Repeated {
  name: string;
  pieces: Piece[];
  matrices: Matrix4[];
}

export interface SourceModel {
  pieces: Piece[];
  repeated: Repeated[];
  lamps: SourceLamp[];
}

export const FLOOR_NAME = /^Floor_(\d{2})$/;
export const UNIT_NAME = /^Unit_(\d{4})$/;
const LAMP_NAME = /^(?:Unit_(\d{4})|[A-Za-z]+(?:_\d{2})?)_Lamp(?:_(.*))?$/;
/** Copies of one mesh needed before it is worth instancing. */
const REPEATS = 5;

export async function readSource(path: string): Promise<Document> {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
  return io.read(path);
}

interface Place {
  floor: number | null;
  unit: string | null;
  mask: string | null;
}

/** The floor numbers present, which fixes where the roof sits. */
function roofFloor(document: Document): number {
  const floors = document.getRoot().listNodes().map((n) => FLOOR_NAME.exec(n.getName())).filter((m) => m !== null);
  return Math.max(0, ...floors.map((m) => Number(m[1]))) + 1;
}

/** Flattens the scene. `instancing` keeps repeated objects together, which suits trees but not façades. */
export function collect(document: Document, { instancing = false } = {}): SourceModel {
  const model: SourceModel = { pieces: [], repeated: [], lamps: [] };
  const roof = roofFloor(document);
  const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0];
  const uses = new Map<unknown, Node[]>();

  const visit = (node: Node, inherited: Place) => {
    const name = node.getName();
    const place = { ...inherited };
    const floor = FLOOR_NAME.exec(name);
    if (floor) place.floor = Number(floor[1]);
    if (name === 'Roof') place.floor = roof;
    const unit = UNIT_NAME.exec(name);
    if (unit) place.unit = unit[1];
    const extras = node.getExtras();
    if (typeof extras.mask === 'string') place.mask = extras.mask.toLowerCase();

    const mesh = node.getMesh();
    const world = new Matrix4().fromArray(node.getWorldMatrix());
    if (mesh) {
      uses.set(mesh, [...(uses.get(mesh) ?? []), node]);
      model.pieces.push(...flatten(node, world, place));
    } else {
      const lamp = LAMP_NAME.exec(name.replace(/\.\d{3}$/, ''));
      if (lamp) {
        const number = (key: string) => (typeof extras[key] === 'number' ? (extras[key] as number) : null);
        model.lamps.push({
          name,
          unit: lamp[1] ?? place.unit,
          room: (lamp[2] ?? '').replace(/_?\d+$/, ''),
          position: new Vector3().setFromMatrixPosition(world).toArray(),
          power: number('power') ?? 2,
          switchOn: number('switchOn'),
        });
      }
    }
    for (const child of node.listChildren()) visit(child, place);
  };
  for (const node of scene?.listChildren() ?? []) visit(node, { floor: null, unit: null, mask: null });

  if (instancing) {
    for (const nodes of uses.values()) {
      if (nodes.length < REPEATS) continue;
      const names = new Set(nodes.map((n) => n.getName()));
      model.pieces = model.pieces.filter((p) => !names.has(p.name));
      model.repeated.push({
        name: nodes[0].getName().replace(/\.\d{3}$/, ''),
        pieces: flatten(nodes[0], new Matrix4(), { floor: null, unit: null, mask: null }),
        matrices: nodes.map((n) => new Matrix4().fromArray(n.getWorldMatrix())),
      });
    }
  }
  return model;
}

/** A node's triangles in world metres. */
export function flatten(node: Node, world: Matrix4, place: Place): Piece[] {
  const normalMatrix = new Matrix3().getNormalMatrix(world);
  const mirrored = world.determinant() < 0;
  const v = new Vector3();
  return node.getMesh()!.listPrimitives().filter((p) => p.getMode() === 4).map((primitive) => {
    const read = (semantic: string, size: number): number[] | null => {
      const accessor = primitive.getAttribute(semantic);
      if (!accessor) return null;
      const out: number[] = [];
      const element: number[] = [];
      for (let i = 0; i < accessor.getCount(); i++) {
        accessor.getElement(i, element);
        for (let k = 0; k < size; k++) out.push(element[k] ?? 1);
      }
      return out;
    };
    const position = read('POSITION', 3);
    if (!position) throw new Error(`${node.getName()} has no shape`);
    const count = position.length / 3;
    const index = Array.from(primitive.getIndices()?.getArray() ?? Array.from({ length: count }, (_, i) => i));
    const normal = read('NORMAL', 3) ?? faceNormals(position, index);
    for (let i = 0; i < count; i++) {
      v.fromArray(position, i * 3).applyMatrix4(world).toArray(position, i * 3);
      v.fromArray(normal, i * 3).applyMatrix3(normalMatrix).normalize().toArray(normal, i * 3);
    }
    if (mirrored) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    const material = primitive.getMaterial();
    return {
      name: node.getName(),
      ...place,
      material,
      role: roleOf(material?.getName() ?? ''),
      position,
      normal,
      index,
      uv: read('TEXCOORD_0', 2),
      lightUv: read('TEXCOORD_1', 2),
      color: read('COLOR_0', 3),
      bake: Array.from({ length: count }, () => [1, 0, 2]).flat(),
    };
  });
}

function faceNormals(position: number[], index: number[]): number[] {
  const normal = new Array<number>(position.length).fill(0);
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(position, index[i] * 3);
    b.fromArray(position, index[i + 1] * 3).sub(a);
    c.fromArray(position, index[i + 2] * 3).sub(a);
    b.cross(c);
    for (let k = 0; k < 3; k++) {
      normal[index[i + k] * 3] += b.x;
      normal[index[i + k] * 3 + 1] += b.y;
      normal[index[i + k] * 3 + 2] += b.z;
    }
  }
  return normal;
}

export const triangles = (pieces: readonly BakeSurface[]): number => pieces.reduce((sum, p) => sum + p.index.length / 3, 0);
