import { Ray, Vector3, DoubleSide } from 'three';
import type { MaterialRole } from '../../src/data/materialRoles.ts';
import { bakeOcclusion, buildBvh } from '../lib/occlusion.ts';
import type { Piece, SourceLamp } from './source.ts';

const CLEAR = new Set<MaterialRole>(['glass', 'leaf', 'grass', 'lamp']);
const INDOORS = new Set<MaterialRole>(['interior', 'fabric']);
/** Lampshades glow by themselves; this is how brightly. */
const SHADE_GLOW = 8;
/** Light bounced around a lit room, on top of what comes straight from its lamps. */
const BOUNCE = 0.16;
/** Beyond this a lamp adds too little to be worth a ray. */
const LAMP_REACH = 6.5;
const NEVER = 2;

/** Splits any edge longer than `most` metres, so light stored per vertex has somewhere to go. */
export function tessellate(piece: Piece, most: number): Piece {
  const out: Piece = {
    ...piece,
    position: [...piece.position],
    normal: [...piece.normal],
    bake: [...piece.bake],
    uv: piece.uv && [...piece.uv],
    lightUv: piece.lightUv && [...piece.lightUv],
    color: piece.color && [...piece.color],
  };
  const arrays: [number[] | null, number][] = [[out.position, 3], [out.normal, 3], [out.bake, 3], [out.uv, 2], [out.lightUv, 2], [out.color, 3]];
  const p = out.position;
  const long = (a: number, b: number) =>
    (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2 > most * most;

  let index = piece.index;
  // Deciding per edge keeps neighbours in step, so no cracks open between them.
  for (let pass = 0; pass < 12; pass++) {
    const middles = new Map<string, number>();
    const middle = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let m = middles.get(key);
      if (m === undefined) {
        m = p.length / 3;
        for (const [array, size] of arrays) {
          if (array) for (let k = 0; k < size; k++) array.push((array[a * size + k] + array[b * size + k]) / 2);
        }
        middles.set(key, m);
      }
      return m;
    };
    const next: number[] = [];
    let split = false;
    for (let i = 0; i < index.length; i += 3) {
      let [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      let cuts = [long(a, b), long(b, c), long(c, a)];
      const count = cuts.filter(Boolean).length;
      if (!count) {
        next.push(a, b, c);
        continue;
      }
      split = true;
      if (count === 3) {
        const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
        next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
        continue;
      }
      // Turn the triangle until its first edge is cut, and with two cuts its last is not.
      while (!(cuts[0] && (count === 1 || cuts[1]))) {
        [a, b, c] = [b, c, a];
        cuts = [cuts[1], cuts[2], cuts[0]];
      }
      const ab = middle(a, b);
      if (count === 1) next.push(a, ab, c, ab, b, c);
      else {
        const bc = middle(b, c);
        next.push(a, ab, c, ab, bc, c, ab, b, bc);
      }
    }
    index = next;
    if (!split) break;
  }
  out.index = index;
  return out;
}

/** A large ground plane, so light doesn't arrive from beneath a building imported on its own. */
const ground = (): Piece => ({
  name: 'ground',
  material: null,
  role: 'stone',
  floor: null,
  unit: null,
  mask: null,
  position: [-60, -0.02, 60, 60, -0.02, 60, 60, -0.02, -60, -60, -0.02, -60],
  normal: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  index: [0, 1, 2, 0, 2, 3],
  uv: null,
  lightUv: null,
  color: null,
  bake: new Array(12).fill(1),
});

/** Same name, same answer, every time the model is imported. */
function chance(text: string): number {
  let h = 2166136261;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** When a room's lamps come on. About one room in six stays dark; shared areas light first. */
export function switchOnTime(lamp: Pick<SourceLamp, 'unit' | 'room' | 'switchOn'>): number {
  if (lamp.switchOn !== null) return lamp.switchOn;
  if (!lamp.unit) return 0.02;
  const key = `${lamp.unit}/${lamp.room}`;
  return chance(`${key}/dark`) < 0.17 ? NEVER : 0.08 + 0.84 * chance(`${key}/hour`);
}

/**
 * Calculates the light a browser can't: how much sky each point sees, and what
 * arrives from nearby lamps. Pieces covered by a light mask keep the artist's
 * version of both and only need to know when their lamps switch on.
 */
export function bakeLight(pieces: Piece[], lamps: readonly SourceLamp[], { withGround = true } = {}): void {
  const solids = pieces.filter((p) => !CLEAR.has(p.role));
  if (withGround) solids.push(ground());
  const blockers = new Set(solids);
  bakeOcclusion([...pieces, ...solids.slice(withGround ? -1 : solids.length)], {
    blocks: (p) => blockers.has(p),
    receives: (p) => p.role !== 'glass' && p.role !== 'lamp' && p.role !== 'ground' && p.name !== 'ground' && !p.mask,
  });
  if (!lamps.length) {
    for (const piece of pieces) if (piece.role === 'lamp') for (let i = 1; i < piece.bake.length; i += 3) piece.bake[i] = SHADE_GLOW;
    return;
  }

  const bvh = buildBvh(solids);
  const timed = lamps.map((l) => ({ at: new Vector3(...l.position), power: l.power, on: switchOnTime(l), unit: l.unit }));
  const point = new Vector3();
  const normal = new Vector3();
  const ray = new Ray();
  for (const piece of pieces) {
    if (piece.role === 'glass' || piece.role === 'leaf' || piece.role === 'grass') continue;
    const near = timed.filter((l) => distanceToBox(l.at, piece.position) < LAMP_REACH);
    if (!near.length) continue;
    for (let i = 0; i < piece.position.length; i += 3) {
      point.fromArray(piece.position, i);
      normal.fromArray(piece.normal, i);
      let sum = 0;
      let strongest = 0;
      let on = NEVER;
      let closest = LAMP_REACH;
      for (const lamp of near) {
        ray.direction.copy(lamp.at).sub(point);
        const distance = ray.direction.length();
        if (distance > LAMP_REACH) continue;
        ray.direction.divideScalar(distance || 1);
        const cos = ray.direction.dot(normal);
        const amount = (lamp.power * Math.max(0, cos * 0.85 + 0.15)) / (distance * distance + 0.35);
        if (piece.role === 'lamp') {
          if (distance < closest) [closest, on] = [distance, lamp.on];
          continue;
        }
        // Until a lamp is seen, follow the nearest one in the same home: corners
        // and spots behind furniture still belong to the room around them.
        if (strongest === 0 && lamp.unit === piece.unit && distance < closest) [closest, on] = [distance, lamp.on];
        if (amount < 0.01) continue;
        ray.origin.copy(point).addScaledVector(normal, 0.03);
        // Start clear of the surface, or points along a wall's edge shade themselves.
        if (bvh.raycastFirst(ray, DoubleSide, 0.05, distance - 0.05)) continue;
        sum += amount;
        if (amount > strongest) [strongest, on] = [amount, lamp.on];
      }
      if (piece.role === 'lamp') sum = SHADE_GLOW;
      else if (on !== NEVER && INDOORS.has(piece.role)) sum += BOUNCE;
      piece.bake[i + 1] = piece.role === 'lamp' ? sum : Math.min(3.2, sum);
      piece.bake[i + 2] = on;
    }
    settleSwitchOn(piece);
  }
}

/**
 * Gives every triangle a single switch-on time, taken from its brightest
 * corner. Blending two times across one triangle would light it in ragged pieces.
 */
export function settleSwitchOn(piece: Piece): void {
  const { bake, index } = piece;
  const arrays: [number[] | null, number][] = [[piece.position, 3], [piece.normal, 3], [bake, 3], [piece.uv, 2], [piece.lightUv, 2], [piece.color, 3]];
  const copies = new Map<string, number>();
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i], index[i + 1], index[i + 2]];
    const times = corners.map((v) => bake[v * 3 + 2]);
    if (times[0] === times[1] && times[1] === times[2]) continue;
    const brightest = corners.reduce((a, b) => (bake[b * 3 + 1] > bake[a * 3 + 1] ? b : a));
    const on = bake[brightest * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const v = corners[k];
      if (bake[v * 3 + 2] === on) continue;
      const key = `${v}@${on}`;
      let copy = copies.get(key);
      if (copy === undefined) {
        copy = bake.length / 3;
        for (const [array, size] of arrays) if (array) for (let c = 0; c < size; c++) array.push(array[v * size + c]);
        bake[copy * 3 + 2] = on;
        copies.set(key, copy);
      }
      index[i + k] = copy;
    }
  }
}

function distanceToBox(at: Vector3, position: number[]): number {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    const k = i % 3;
    if (position[i] < min[k]) min[k] = position[i];
    if (position[i] > max[k]) max[k] = position[i];
  }
  const gap = (v: number, k: number) => Math.max(min[k] - v, 0, v - max[k]);
  return Math.hypot(gap(at.x, 0), gap(at.y, 1), gap(at.z, 2));
}
