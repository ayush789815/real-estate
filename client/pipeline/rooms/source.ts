import type { Document, Node } from '@gltf-transform/core';
import { Matrix4, Vector3 } from 'three';
import type { ApartmentPlan } from '../../src/data/apartments/plan.ts';
import { flatten, type Piece, type SourceLamp } from '../model/source.ts';

/** What a named object is for. The website finds objects by these, never by their shape. */
export type Purpose = 'room' | 'item' | 'view' | 'hotspot' | 'lamp' | 'door' | 'collision';

export interface Named {
  node: Node;
  purpose: Purpose;
  /** The room, item or doorway it stands for: `Master`, `Master_Bed`, `Hall_Bedroom2`. */
  id: string;
  position: [number, number, number];
  /** Blender added `.001`, so something else already has this name. */
  copy: boolean;
}

export interface RoomSource {
  named: Named[];
  /** Geometry by the node that holds it, in world metres. */
  meshes: { node: Node; pieces: Piece[]; room: string | null; item: string | null; purpose: Purpose | null }[];
  lamps: SourceLamp[];
}

const PREFIXES: [RegExp, Purpose][] = [
  [/^Item_(.+)$/, 'item'],
  [/^View_(.+)$/, 'view'],
  [/^Hotspot_(.+)$/, 'hotspot'],
  [/^Lamp_(.+)$/, 'lamp'],
  [/^Door_(.+)$/, 'door'],
];

export function purposeOf(name: string, plan: ApartmentPlan): { purpose: Purpose; id: string; copy: boolean } | null {
  const clean = name.replace(/\.\d{3}$/, '');
  const copy = clean !== name;
  if (plan.rooms.some((r) => r.id === clean)) return { purpose: 'room', id: clean, copy };
  if (clean === 'Collision') return { purpose: 'collision', id: clean, copy };
  for (const [pattern, purpose] of PREFIXES) {
    const match = pattern.exec(clean);
    if (match) return { purpose, id: match[1], copy };
  }
  return null;
}

/** Reads a room file without changing it. */
export function readRooms(document: Document, plan: ApartmentPlan): RoomSource {
  const source: RoomSource = { named: [], meshes: [], lamps: [] };
  const scene = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0];

  const visit = (node: Node, within: { room: string | null; item: string | null; purpose: Purpose | null }) => {
    const here = { ...within };
    const world = new Matrix4().fromArray(node.getWorldMatrix());
    const found = purposeOf(node.getName(), plan);
    if (found) {
      const position = new Vector3().setFromMatrixPosition(world).toArray();
      source.named.push({ node, position, ...found });
      here.purpose = found.purpose;
      if (found.purpose === 'room') here.room = found.id;
      if (found.purpose === 'item') here.item = found.id;
      if (found.purpose === 'lamp') {
        const { power } = node.getExtras();
        source.lamps.push({
          name: node.getName(),
          unit: null,
          room: found.id.split('_')[0],
          position,
          power: typeof power === 'number' ? power : 2,
          switchOn: 0.02,
        });
      }
    }
    if (node.getMesh()) source.meshes.push({ node, pieces: flatten(node, world, { floor: null, unit: null, mask: null }), ...here });
    for (const child of node.listChildren()) visit(child, here);
  };
  for (const node of scene?.listChildren() ?? []) visit(node, { room: null, item: null, purpose: null });
  return source;
}
