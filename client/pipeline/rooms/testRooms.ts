import { Accessor, Document, type Material, type Node } from '@gltf-transform/core';
import { Matrix4, Vector3 } from 'three';
import { CORNER_BAY as plan } from '../../src/data/apartments/cornerBay.ts';
import { detailOf } from '../../src/data/apartments/details.ts';
import type { Doorway, Item, Rect } from '../../src/data/apartments/plan.ts';
import { roomsIn, type RoomFileId } from '../../src/data/apartments/roomFiles.ts';
import { solids } from '../../src/data/apartments/solids.ts';
import { BUILDING, floorY } from '../../src/data/building.ts';
import { linear, type MaterialName, type Vec3 } from '../lib/mesher.ts';
import { wallFaces, windows } from './surfaces.ts';
import { layOut, QuadMesher, type LightMapLayout, type Quad } from './unwrap.ts';

const FLOOR = floorY(Number(plan.modelledIn.slice(0, 2)));
const CLEAR = BUILDING.floorHeight - BUILDING.slab;
const TOP = FLOOR + CLEAR;
/** Plaster hangs just below the slab. In the bay it also has to cover the bronze lining, 9 cm lower. */
const PLASTER = TOP - 0.015;
const BAY_PLASTER = TOP - 0.1;
const inBay = (area: Rect): boolean => area[3] > BUILDING.front + 0.2;
const ceilingAt = (area: Rect): number => (inBay(area) ? BAY_PLASTER : PLASTER);
const DOOR = 2.4;
const EYE = 1.6;

const WALL = linear('#c9cac8');
const CEILING = linear('#dcdcda');
const GROUND = linear('#a9aba9');
const ITEM = linear('#8d9294');
const LEAF = linear('#b3b6b6');

/** Heights of plain boxes standing in for furniture: the first match wins. */
const HEIGHTS: [RegExp, number][] = [
  [/Shower/, 0.03], [/Refrigerator|Ovens/, 2.3], [/Wardrobe|Coats|Storage/, 2.6], [/Laundry/, 1.75],
  [/Hob|Island|Sink$/, 0.92], [/Vanity/, 0.85], [/Stool/, 0.68], [/Dining_Table|Desk$|Dressing_Table/, 0.75], [/Console/, 0.85],
  [/Dining_Chair|DeskChair/, 0.82], [/Sofa|Armchair|_Seat_/, 0.78], [/CoffeeTable|Balcony_Table/, 0.38], [/BaySeat|Lounger|Toilet/, 0.45],
  [/Television/, 0.5], [/_Bedside/, 0.5], [/_Bed$/, 0.58], [/_Bath$/, 0.58], [/Planter/, 0.6],
];
const heightOf = (item: Item): number => HEIGHTS.find(([pattern]) => pattern.test(item.id))?.[1] ?? 0.5;

const NAMES: Partial<Record<MaterialName, string>> = { Interior: 'INT_Test', Glass: 'GLS_Test', Lamp: 'LMP_Test', Mirror: 'MIR_Test' };

class RoomWriter {
  readonly doc = new Document();
  private readonly buffer = this.doc.createBuffer();
  private readonly scene = this.doc.createScene('Scene');
  private readonly materials = new Map<MaterialName, Material>();
  /** Every flat surface that gets light, with where to write its place in the light map. */
  private readonly lit: { quad: Quad; parent: Node; position: number[]; light: Float32Array<ArrayBuffer>; accessor: Accessor }[] = [];

  empty(name: string, parent: Node | null, at: Vec3 = [0, 0, 0]): Node {
    const node = this.doc.createNode(name).setTranslation(at);
    if (parent) parent.addChild(node);
    else this.scene.addChild(node);
    return node;
  }

  /** One object per material used. Positions are relative to the parent, as Blender exports them. */
  mesh(name: string, parent: Node, mesher: QuadMesher, lit = true): void {
    const [ox, oy, oz] = parent.getWorldTranslation();
    const attribute = (data: number[], type: 'VEC2' | 'VEC3') =>
      this.doc.createAccessor().setType(Accessor.Type[type]).setArray(new Float32Array(data)).setBuffer(this.buffer);
    for (const part of mesher.parts) {
      const light = new Float32Array((part.position.length / 3) * 2);
      const accessor = this.doc.createAccessor().setType(Accessor.Type.VEC2).setBuffer(this.buffer);
      const maps = lit && part.tag.material !== 'Glass';
      if (maps) for (const quad of mesher.quads.filter((q) => q.part === part)) this.lit.push({ quad, parent, position: part.position, light, accessor });
      const local = part.position.map((v, i) => v - [ox, oy, oz][i % 3]);
      const primitive = this.doc
        .createPrimitive()
        .setAttribute('POSITION', attribute(local, 'VEC3'))
        .setAttribute('NORMAL', attribute(part.normal, 'VEC3'))
        .setAttribute('TEXCOORD_0', attribute(part.uv, 'VEC2'))
        .setAttribute('COLOR_0', attribute(part.color, 'VEC3'))
        .setIndices(this.doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(part.index)).setBuffer(this.buffer))
        .setMaterial(this.material(part.tag.material));
      if (maps) primitive.setAttribute('TEXCOORD_1', accessor);
      else accessor.dispose();
      const label = part.tag.material === 'Interior' ? name : `${name}_${part.tag.material}`;
      parent.addChild(this.doc.createNode(label).setMesh(this.doc.createMesh(label).addPrimitive(primitive)));
    }
  }

  /** Gives every surface a place of its own in the light map, and says where each one ended up in the building. */
  unwrap(): LightMapLayout {
    const layout = layOut(
      this.lit.map(({ quad: { origin, u, v, part }, parent }) => {
        // A door is drawn shut and then turned.
        const world = new Matrix4().fromArray(parent.getWorldMatrix());
        const [ox, oy, oz] = parent.getWorldTranslation();
        const turned = (d: Vec3) => new Vector3(...d).transformDirection(world).multiplyScalar(Math.hypot(...d)).toArray();
        const at = new Vector3(origin[0] - ox, origin[1] - oy, origin[2] - oz).applyMatrix4(world).toArray();
        const albedo = part.color[0] * 0.2126 + part.color[1] * 0.7152 + part.color[2] * 0.0722;
        return { origin: at, u: turned(u), v: turned(v), albedo, lamp: part.tag.material === 'Lamp' };
      }),
    );
    this.lit.forEach(({ quad, position, light }, i) => {
      const { x, y, w, h } = layout.places[i];
      const along = (p: number, d: Vec3) => {
        let sum = 0;
        for (let k = 0; k < 3; k++) sum += (position[p * 3 + k] - quad.origin[k]) * d[k];
        return sum / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
      };
      for (let p = quad.from; p < quad.to; p++) {
        light[p * 2] = (x + along(p, quad.u) * w) / layout.size;
        light[p * 2 + 1] = (y + along(p, quad.v) * h) / layout.size;
      }
    });
    for (const { light, accessor } of this.lit) accessor.setArray(light);
    return layout;
  }

  private material(name: MaterialName): Material {
    let material = this.materials.get(name);
    if (!material) {
      material = this.doc.createMaterial(NAMES[name]).setMetallicFactor(0).setRoughnessFactor(0.9);
      if (name === 'Glass') material.setBaseColorFactor([0.5, 0.56, 0.56, 0.12]).setRoughnessFactor(0.03).setAlphaMode('BLEND');
      if (name === 'Mirror') material.setMetallicFactor(1).setRoughnessFactor(0.02);
      this.materials.set(name, material);
    }
    return material;
  }
}

const grey = { material: 'Interior' as const };
const glass = { material: 'Glass' as const };
const mirror = { material: 'Mirror' as const };
/** Over the basins: the one mirror that shows a true reflection. */
const MIRRORS: Record<string, { at: number; from: number; to: number }> = { MasterBath: { at: 13.384, from: -2.1, to: -0.7 } };
/** Fine enough for the light stored in each corner to show the shape of a room. */
const CELL = 0.4;

function level(mesher: QuadMesher, [x0, z0, x1, z1]: Rect, y: number, up: boolean, color: Vec3): void {
  if (up) mesher.quad(grey, [x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], { color, cell: CELL });
  else mesher.quad(grey, [x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], { color, cell: CELL });
}

/** An upright rectangle between two points on the plan, facing (nx, nz). */
function upright(mesher: QuadMesher, tag: typeof grey | typeof glass | typeof mirror, a: readonly number[], b: readonly number[], facing: readonly number[], y0: number, y1: number, color: Vec3): void {
  // quad() faces along u × v; with v upwards that is (-uz, ux) on the plan.
  const forward = -(b[1] - a[1]) * facing[0] + (b[0] - a[0]) * facing[1] > 0;
  const [p, q] = forward ? [a, b] : [b, a];
  mesher.quad(tag, [p[0], y0, p[1]], [q[0] - p[0], 0, q[1] - p[1]], [0, y1 - y0, 0], { color, cell: tag === grey ? CELL : Infinity });
}

function buildRoom(writer: RoomWriter, id: string): void {
  const room = plan.rooms.find((r) => r.id === id)!;
  const node = writer.empty(id, null);
  const floor = new QuadMesher();
  const ceiling = new QuadMesher();
  const walls = new QuadMesher();
  const panes = new QuadMesher();
  for (const area of room.area) {
    level(floor, area, FLOOR, true, GROUND);
    if (room.outside) continue;
    level(ceiling, area, ceilingAt(area), false, CEILING);
    // The step down into the bay.
    if (inBay(area)) upright(ceiling, grey, [area[0], area[1]], [area[2], area[1]], [0, -1], BAY_PLASTER, PLASTER, CEILING);
  }
  for (const f of wallFaces(plan).filter((w) => w.room === id)) upright(walls, grey, f.from, f.to, f.facing, f.lintel ? FLOOR + DOOR : FLOOR, TOP, WALL);
  for (const w of windows(plan).filter((win) => win.room === id)) {
    level(floor, w.reveal, FLOOR, true, GROUND);
    level(ceiling, w.reveal, ceilingAt(w.reveal), false, CEILING);
    const [x0, z0, x1, z1] = w.reveal;
    w.jambs.forEach((solid, end) => {
      if (!solid) return;
      if (w.along) upright(walls, grey, [x0, end ? z1 : z0], [x1, end ? z1 : z0], [0, end ? -1 : 1], FLOOR, TOP, WALL);
      else upright(walls, grey, [end ? x1 : x0, z0], [end ? x1 : x0, z1], [end ? -1 : 1, 0], FLOOR, TOP, WALL);
    });
    for (const [a, b] of w.panes) {
      if (w.along) upright(panes, glass, [w.at, a], [w.at, b], [1, 0], FLOOR, TOP, WALL);
      else upright(panes, glass, [a, w.at], [b, w.at], [0, 1], FLOOR, TOP, WALL);
    }
  }
  if (room.outside) {
    for (const rail of plan.railings) {
      const [x0, z0, x1, z1] = rail;
      const belongs = room.area.some((a) => x0 < a[2] + 0.1 && x1 > a[0] - 0.1 && z0 < a[3] + 0.1 && z1 > a[1] - 0.1);
      const along = x1 - x0 > z1 - z0;
      if (belongs) upright(panes, glass, along ? [x0, (z0 + z1) / 2] : [(x0 + x1) / 2, z0], along ? [x1, (z0 + z1) / 2] : [(x0 + x1) / 2, z1], along ? [0, 1] : [1, 0], FLOOR, FLOOR + 1.05, WALL);
    }
  }
  writer.mesh(`${id}_Floor`, node, floor);
  if (!room.outside) {
    writer.mesh(`${id}_Ceiling`, node, ceiling);
    writer.mesh(`${id}_Walls`, node, walls);
  }
  if (panes.parts.length) writer.mesh(`${id}_Glazing`, node, panes);

  for (const item of plan.items.filter((i) => i.room === id)) {
    const [x0, z0, x1, z1] = item.area;
    const h = heightOf(item);
    const centre: Vec3 = [(x0 + x1) / 2, FLOOR, (z0 + z1) / 2];
    const empty = writer.empty(`Item_${item.id}`, node, centre);
    const box = new QuadMesher();
    box.box(grey, [x0 + 0.004, FLOOR + 0.002, z0 + 0.004], [x1 - 0.004, FLOOR + h, z1 - 0.004], { color: ITEM, cell: CELL, skip: ['-y'] });
    writer.mesh(`${item.id}_Box`, empty, box);
    if (detailOf(plan, item.id)) writer.empty(`Hotspot_${item.id}`, node, [centre[0], FLOOR + Math.min(h + 0.15, 1.4), centre[2]]);
  }
  const silvered = MIRRORS[id];
  if (silvered) {
    const pane = new QuadMesher();
    upright(pane, mirror, [silvered.at, silvered.from], [silvered.at, silvered.to], [1, 0], FLOOR + 1.05, FLOOR + 2.2, WALL);
    writer.mesh(`${id}_Pane`, node, pane);
  }
  const view = plan.views.find((v) => v.room === id);
  if (view) {
    // Looks along -Z, like a camera.
    const yaw = Math.atan2(view.from[0] - view.to[0], view.from[1] - view.to[1]);
    writer.empty(`View_${id}_Main`, node, [view.from[0], FLOOR + EYE, view.from[1]]).setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
  }
  if (room.outside) return;
  room.area.forEach((area, i) => {
    const [x0, z0, x1, z1] = area;
    const above = ceilingAt(area);
    const at: Vec3 = [(x0 + x1) / 2, TOP - 0.25, (z0 + z1) / 2];
    writer.empty(`Lamp_${id}_${i + 1}`, node, at).setExtras({ power: Math.min(3, 0.8 + (x1 - x0) * (z1 - z0) * 0.12) });
    const disc = new QuadMesher();
    disc.box({ material: 'Lamp' }, [at[0] - 0.12, above - 0.05, at[2] - 0.12], [at[0] + 0.12, above - 0.002, at[2] + 0.12], { cell: 1 });
    writer.mesh(`${id}_Fitting_${i + 1}`, node, disc);
  });
}

/** The side of a balcony door with more fixed glass to stand behind: -1 west, 1 east. */
function glazedSide([x0, z0, x1, z1]: Rect): -1 | 1 {
  const pane = plan.glass.find((g) => g[0] < x0 && g[2] > x1 && g[1] >= z0 && g[3] <= z1)!;
  return x0 - pane[0] > pane[2] - x1 ? -1 : 1;
}

function door(writer: RoomWriter, { id, gap: [x0, z0, x1, z1], kind, pocket, rooms }: Doorway): void {
  if (kind === 'open') return;
  const width = x1 - x0;
  const mid = (z0 + z1) / 2;
  const leaf = new QuadMesher();
  if (kind === 'hinged') {
    // Opens against the side wall, as drawn on the plan. The front door stays shut.
    const shut = rooms.includes('Outside');
    const down = rooms[1] === 'Dressing';
    const hinge = writer.empty(`Door_${id}`, null, [x0, FLOOR, down ? z1 : shut ? mid : z0]);
    const [hx, , hz] = hinge.getTranslation();
    leaf.box(grey, [hx, FLOOR + 0.008, hz - 0.02], [hx + width, FLOOR + DOOR - 0.005, hz + 0.02], { color: LEAF, cell: CELL });
    writer.mesh(`${id}_Leaf`, hinge, leaf);
    const turn = shut ? 0 : down ? -Math.PI / 2 : Math.PI / 2;
    hinge.setRotation([0, Math.sin(turn / 2), 0, Math.cos(turn / 2)]);
    return;
  }
  // Pocket doors slide out of sight; balcony doors stand behind the fixed glass beside them.
  const slide = kind === 'sliding' ? width * glazedSide([x0, z0, x1, z1]) : width * (pocket === 'west' ? -0.94 : 0.94);
  const node = writer.empty(`Door_${id}`, null, [x0 + slide, FLOOR, mid]);
  const high = kind === 'sliding' ? CLEAR : DOOR;
  const z = kind === 'sliding' ? mid - 0.04 : mid;
  if (kind === 'sliding') leaf.box(glass, [x0 + slide, FLOOR, z - 0.01], [x1 + slide, FLOOR + high, z + 0.01], { cell: Infinity });
  else leaf.box(grey, [x0 + slide, FLOOR + 0.008, z - 0.02], [x1 + slide, FLOOR + high - 0.005, z + 0.02], { color: LEAF, cell: CELL });
  writer.mesh(`${id}_Leaf`, node, leaf);
}

function buildShell(writer: RoomWriter): void {
  // The inside of each opening: threshold, sides and head.
  const frames = new QuadMesher();
  for (const { gap, kind } of plan.doorways) {
    const [x0, z0, x1, z1] = gap;
    if (kind === 'sliding' || (x1 - x0) * (z1 - z0) < 1e-6) continue;
    const top = kind === 'open' ? PLASTER : FLOOR + DOOR;
    level(frames, gap, FLOOR, true, GROUND);
    level(frames, gap, top, false, CEILING);
    upright(frames, grey, [x0, z0], [x0, z1], [1, 0], FLOOR, top, WALL);
    upright(frames, grey, [x1, z0], [x1, z1], [-1, 0], FLOOR, top, WALL);
  }
  writer.mesh('Openings_Frames', writer.empty('Openings', null), frames);
  for (const d of plan.doorways) door(writer, d);

  const limits = new QuadMesher();
  const block = ([x0, z0, x1, z1]: Rect, height: number) => limits.box(grey, [x0, FLOOR, z0], [x1, FLOOR + height, z1], { cell: Infinity });
  for (const { area, kind, item } of solids(plan)) block(area, item ? heightOf(item) : kind === 'railing' ? 1.05 : CLEAR);
  writer.mesh('Collision', writer.empty('Limits', null), limits, false);
}

/** One file of grey test rooms, as an artist would export it, and what is needed to work out its light. */
export function buildTestRooms(file: RoomFileId): { document: Document; layout: LightMapLayout } {
  const writer = new RoomWriter();
  if (file === 'shell') buildShell(writer);
  for (const room of roomsIn(file)) buildRoom(writer, room);
  return { layout: writer.unwrap(), document: writer.doc };
}

export const testRoomFile = (file: RoomFileId): Document => buildTestRooms(file).document;
