import { availableParallelism } from 'node:os';
import { isMainThread, Worker, workerData } from 'node:worker_threads';
import { DoubleSide, Ray, Vector3 } from 'three';
import { buildBvh } from '../lib/occlusion.ts';
import { createRng } from '../lib/random.ts';
import { EDGE, type LightMapLayout, type LitSurface } from './unwrap.ts';

/** Light on a file's surfaces without their colour: the same three pictures an artist bakes in Blender. */
export type LightMaps = Record<'sky' | 'sun' | 'lamps', Float32Array>;

export interface TestLamp {
  position: readonly [number, number, number];
  power: number;
}

const RAYS = 96;
/** Metres in front of a surface where its rays start. Boxes stand only 2 mm from walls, and must still see them. */
const CLEARANCE = 0.001;
const BOUNCES = 6;
const SKY = -1;
const DARK = -2;
/** Light one metre from a lamp of power 1. */
const LAMP = 0.5;

/** What every pixel sees around it, and what reaches it directly. Memory shared by the threads that work it out. */
interface Views {
  seen: Int32Array;
  buried: Uint8Array;
  sun: Float32Array;
  lamps: Float32Array;
}

interface Job {
  layouts: readonly LightMapLayout[];
  lamps: readonly TestLamp[];
  sun: readonly [number, number, number];
  blockers: readonly LitSurface[];
  views: Views;
  /** This thread takes every `threads`th surface, starting with this one. */
  thread: number;
  threads: number;
}

function arrange(layouts: readonly LightMapLayout[]) {
  const lit = layouts.flatMap((l) => l.surfaces.map((surface, i) => ({ surface, place: l.places[i] })));
  let total = 0;
  const first = lit.map(({ place }) => (total += place.w * place.h) - place.w * place.h);
  return { lit, first, total };
}

function lookAround({ layouts, lamps, sun: towards, blockers, views, thread, threads }: Job): void {
  const { lit, first } = arrange(layouts);
  const sun = new Vector3(...towards);

  // What rays can hit. Four corners each, in order, so a corner's number says which surface it was.
  const solid = [...lit.map((l) => l.surface), ...blockers].map((surface, i) => ({ surface, i })).filter(({ surface }) => !surface.lamp);
  const corners = ({ origin: o, u, v }: LitSurface) => [o, o.map((c, k) => c + u[k]), o.map((c, k) => c + u[k] + v[k]), o.map((c, k) => c + v[k])].flat();
  const bvh = buildBvh([{ position: solid.flatMap(({ surface }) => corners(surface)), normal: [], index: solid.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)), bake: [] }]);

  const ray = new Ray();
  const [n, t, b, at, away] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const across = (p: Vector3, o: readonly number[], d: readonly number[]) =>
    ((p.x - o[0]) * d[0] + (p.y - o[1]) * d[1] + (p.z - o[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
  const cell = (part: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor(part * count)));

  lit.forEach(({ surface: { origin, u, v }, place }, s) => {
    if (s % threads !== thread) return;
    // The same grain however many threads share the work.
    const rng = createRng(s + 1);
    t.fromArray(u);
    b.fromArray(v);
    n.crossVectors(t, b).normalize();
    t.normalize();
    b.crossVectors(n, t);
    for (let j = 0; j < place.h; j++) {
      for (let i = 0; i < place.w; i++) {
        const p = first[s] + j * place.w + i;
        const [fu, fv] = [(i + 0.5) / place.w, (j + 0.5) / place.h];
        at.set(origin[0] + u[0] * fu + v[0] * fv, origin[1] + u[1] * fu + v[1] * fv, origin[2] + u[2] * fu + v[2] * fv).addScaledVector(n, CLEARANCE);
        const turn = rng() * Math.PI * 2;
        let behind = 0;
        for (let k = 0; k < RAYS; k++) {
          const r = Math.sqrt((k + rng()) / RAYS);
          const a = turn + k * 2.399963;
          ray.origin.copy(at);
          ray.direction.set(0, 0, 0).addScaledVector(t, r * Math.cos(a)).addScaledVector(b, r * Math.sin(a)).addScaledVector(n, Math.sqrt(1 - r * r));
          const hit = bvh.raycastFirst(ray, DoubleSide, 0, 60);
          let found = SKY;
          if (hit?.face) {
            const { surface: other, i: index } = solid[Math.floor(hit.face.a / 4)];
            if (hit.face.normal.dot(ray.direction) > 0) {
              behind += 1;
              found = DARK;
            } else if (index >= lit.length) found = DARK;
            else {
              const { w, h } = lit[index].place;
              found = first[index] + cell(across(hit.point, other.origin, other.v), h) * w + cell(across(hit.point, other.origin, other.u), w);
            }
          }
          views.seen[p * RAYS + k] = found;
        }
        // Under furniture, or inside a wall.
        if (behind > RAYS * 0.35) views.buried[p] = 1;

        ray.origin.copy(at);
        ray.direction.copy(sun);
        const facing = n.dot(sun);
        if (facing > 0 && !bvh.raycastFirst(ray, DoubleSide, 0, 60)) views.sun[p] = facing / Math.PI;
        for (const lamp of lamps) {
          away.fromArray(lamp.position).sub(at);
          const distance = away.length();
          const cos = away.dot(n) / distance;
          if (cos <= 0 || distance > 9) continue;
          ray.direction.copy(away).divideScalar(distance);
          if (!bvh.raycastFirst(ray, DoubleSide, 0, distance)) views.lamps[p] += (LAMP * lamp.power * cos) / (distance * distance + 0.35);
        }
      }
    }
  });
}

/**
 * Works out how light travels through the test rooms, so that importing and
 * showing light maps can be proven before an artist delivers any. Not a
 * substitute for a Blender bake: it is coarse, and knows one shade of grey.
 *
 * Every pixel looks around once, along 96 rays, and remembers what it saw. Each
 * bounce of light then only adds up what those places had after the last one.
 */
export async function bakeTestLight(layouts: readonly LightMapLayout[], lamps: readonly TestLamp[], sun: Vector3, blockers: readonly LitSurface[]): Promise<LightMaps[]> {
  const { lit, first, total } = arrange(layouts);
  const views: Views = {
    seen: new Int32Array(new SharedArrayBuffer(total * RAYS * 4)),
    buried: new Uint8Array(new SharedArrayBuffer(total)),
    sun: new Float32Array(new SharedArrayBuffer(total * 4)),
    lamps: new Float32Array(new SharedArrayBuffer(total * 4)),
  };
  const { seen, buried } = views;
  // Leaves half the computer free for other work.
  const threads = Math.min(6, Math.max(1, Math.floor(availableParallelism() / 2)));
  await Promise.all(
    Array.from({ length: threads }, (_, thread) => {
      const job: Job = { layouts, lamps, sun: sun.toArray(), blockers, views, thread, threads };
      return new Promise<void>((done, fail) => {
        new Worker(new URL(import.meta.url), { workerData: job }).on('error', fail).on('exit', (code) => (code ? fail(new Error(`The light bake stopped with code ${code}`)) : done()));
      });
    }),
  );
  const albedo = new Float32Array(total);
  lit.forEach(({ surface, place }, s) => albedo.fill(surface.albedo, first[s], first[s] + place.w * place.h));

  /** Everything that arrives by way of other surfaces, or straight from the sky. */
  const gather = (own: Float32Array | null, sky: number): Float32Array => {
    let light = new Float32Array(total);
    for (let bounce = 0; bounce < BOUNCES; bounce++) {
      const next = new Float32Array(total);
      for (let p = 0; p < total; p++) {
        let sum = 0;
        for (let k = p * RAYS; k < (p + 1) * RAYS; k++) {
          const from = seen[k];
          if (from >= 0) sum += albedo[from] * (light[from] + (own ? own[from] : 0));
          else if (from === SKY) sum += sky;
        }
        next[p] = sum / RAYS;
      }
      light = next;
    }
    return light;
  };
  const sky = gather(null, 1);
  const bounced = gather(views.sun, 0);
  const glow = gather(views.lamps, 0);
  for (let p = 0; p < total; p++) glow[p] += views.lamps[p];

  let s = 0;
  return layouts.map(({ size, places }) => {
    const start = s;
    s += places.length;
    const draw = (values: Float32Array) => {
      const image = new Float32Array(size * size);
      places.forEach(({ x, y, w, h }, i) => {
        const from = first[start + i];
        const smooth = settle(values.subarray(from, from + w * h), buried.subarray(from, from + w * h), w, h);
        // The free pixels around it repeat its edge.
        for (let j = -EDGE; j < h + EDGE; j++) {
          for (let k = -EDGE; k < w + EDGE; k++) image[(y + j) * size + x + k] = smooth[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, k))];
        }
      });
      return image;
    };
    return { sky: draw(sky), sun: draw(bounced), lamps: draw(glow) };
  });
}

/** Fills places nobody sees from their neighbours, then takes out the grain that few rays leave behind. */
function settle(values: Float32Array, buried: Uint8Array, w: number, h: number): Float32Array {
  let light = Float32Array.from(values);
  let known = Uint8Array.from(buried, (v) => 1 - v);
  const average = (reach: number, i: number, j: number) => {
    let [sum, weight] = [0, 0];
    for (let y = Math.max(0, j - reach); y <= Math.min(h - 1, j + reach); y++) {
      for (let x = Math.max(0, i - reach); x <= Math.min(w - 1, i + reach); x++) {
        if (!known[y * w + x]) continue;
        const near = Math.exp(-((x - i) ** 2 + (y - j) ** 2) / (reach * reach));
        sum += light[y * w + x] * near;
        weight += near;
      }
    }
    return weight > 0 ? sum / weight : null;
  };
  while (known.some((k) => k) && known.some((k) => !k)) {
    const [next, reached] = [light.slice(), known.slice()];
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        if (known[j * w + i]) continue;
        const value = average(1, i, j);
        if (value === null) continue;
        next[j * w + i] = value;
        reached[j * w + i] = 1;
      }
    }
    [light, known] = [next, reached];
  }
  return light.map((v, p) => average(2, p % w, Math.floor(p / w)) ?? v);
}

if (!isMainThread) lookAround(workerData as Job);
