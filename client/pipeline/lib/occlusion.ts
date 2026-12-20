import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Part } from './mesher.ts';
import { createRng } from './random.ts';

const SOLID = new Set(['Concrete', 'Bronze', 'Timber', 'Interior', 'Paving']);

/** The vertex data baking reads and writes. `bake` holds three values per vertex; sky visibility is the first. */
export interface BakeSurface {
  position: number[];
  normal: number[];
  index: number[];
  bake: number[];
}

interface Options<T> {
  rays?: number;
  reach?: number;
  floor?: number;
  blocks?: (surface: T) => boolean;
  receives?: (surface: T) => boolean;
}

const isSolid = (surface: BakeSurface) => SOLID.has((surface as Part).tag.material);

/** A ray-casting structure over a set of surfaces. */
export function buildBvh(surfaces: readonly BakeSurface[]): MeshBVH {
  const position: number[] = [];
  const index: number[] = [];
  for (const surface of surfaces) {
    const base = position.length / 3;
    for (const p of surface.position) position.push(p);
    for (const i of surface.index) index.push(base + i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  return new MeshBVH(geometry);
}

/**
 * Bakes sky visibility into every vertex by casting cosine-weighted rays
 * against the whole model. Glass and leaves let light through. This is what
 * makes balconies, soffits and rooms sit in believable shade: an environment
 * map on its own lights a recess as brightly as a roof.
 */
export function bakeOcclusion<T extends BakeSurface>(
  parts: T[],
  { rays = 72, reach = 45, floor = 0.06, blocks = isSolid, receives = isSolid }: Options<T> = {},
): void {
  const bvh = buildBvh(parts.filter(blocks));

  const rng = createRng(99);
  const samples = Array.from({ length: rays }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / rays);
    const a = i * 2.399963;
    return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)] as const;
  });

  const ray = new Ray();
  const n = new Vector3();
  const t = new Vector3();
  const b = new Vector3();

  for (const part of parts) {
    if (!receives(part)) continue;
    const count = part.position.length / 3;
    const value = new Float32Array(count);
    const valid = new Uint8Array(count);
    for (let v = 0; v < count; v++) {
      n.fromArray(part.normal, v * 3);
      t.set(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize();
      b.crossVectors(n, t);
      const spin = rng() * Math.PI * 2;
      const cs = Math.cos(spin);
      const sn = Math.sin(spin);
      let sky = 0;
      let inside = 0;
      for (const [sx, sy, sz] of samples) {
        const x = sx * cs - sy * sn;
        const y = sx * sn + sy * cs;
        ray.direction.set(0, 0, 0).addScaledVector(t, x).addScaledVector(b, y).addScaledVector(n, sz);
        ray.origin.fromArray(part.position, v * 3).addScaledVector(n, 0.025);
        const hit = bvh.raycastFirst(ray, DoubleSide, 0, reach);
        if (!hit) sky += 1;
        else {
          if (hit.face && hit.face.normal.dot(ray.direction) > 0) inside += 1;
          // Nearby surfaces bounce some light back; distant ones bounce more.
          sky += 0.16 + 0.34 * Math.min(1, hit.distance / reach);
        }
      }
      value[v] = sky / rays;
      valid[v] = inside / rays > 0.35 ? 0 : 1;
    }
    fillInvalid(part, value, valid);
    for (let v = 0; v < count; v++) part.bake[v * 3] = Math.max(floor, Math.min(1, value[v]));
  }
}

/** Vertices buried inside another solid read as black; borrow from neighbours instead. */
function fillInvalid(part: BakeSurface, value: Float32Array, valid: Uint8Array): void {
  for (let pass = 0; pass < 4; pass++) {
    const sum = new Float32Array(value.length);
    const hits = new Uint16Array(value.length);
    for (let i = 0; i < part.index.length; i += 3) {
      const tri = [part.index[i], part.index[i + 1], part.index[i + 2]];
      for (const a of tri) {
        if (valid[a]) continue;
        for (const c of tri) {
          if (!valid[c]) continue;
          sum[a] += value[c];
          hits[a] += 1;
        }
      }
    }
    let changed = false;
    for (let v = 0; v < value.length; v++) {
      if (!valid[v] && hits[v]) {
        value[v] = (sum[v] / hits[v]) * 0.8;
        valid[v] = 1;
        changed = true;
      }
    }
    if (!changed) break;
  }
}
