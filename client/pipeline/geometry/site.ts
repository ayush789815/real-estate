import { SITE } from '../../src/data/site.ts';
import { smoothstep, tileFbm } from '../lib/noise.ts';
import { linear, Mesher, normalize, type Tag, type Vec3 } from '../lib/mesher.ts';
import { between, createRng, pick } from '../lib/random.ts';

export interface Placement {
  position: Vec3;
  yaw: number;
  scale: number;
}
export type Placements = Record<'TreeTall' | 'TreeSmall' | 'TreeFar' | 'Grass', Placement[]>;

const PAVING: Tag = { material: 'Paving' };
const CONCRETE: Tag = { material: 'Concrete' };
const STONE = linear('#bdb7ab');
const KERB = linear('#b5b0a5');

/** Raised beds on the quay: [x0, z0, x1, z1]. */
const BEDS: [number, number, number, number][] = [
  [-62, 10, -25, 15.5],
  [25, 10, 62, 15.5],
  [-44, -10, -24, -4],
  [24, -10, 44, -4],
];
const BOLLARDS: [number, number][] = Array.from({ length: 23 }, (_, i) => [-60.5 + i * 5.5, 24.2]);

const noise = (x: number, z: number, scale: number, seed: number) =>
  tileFbm(x / scale / 64 + 0.5, z / scale / 64 + 0.5, 64, 64, 4, seed);

/** Where land meets water, as a Z coordinate for each X. */
function shoreline(x: number): number {
  const away = Math.abs(x);
  const wander = noise(x, 0, 90, 3) * 46 * smoothstep(75, 200, away);
  return 25 - smoothstep(66, 420, away) * 190 + smoothstep(700, 1500, away) * 620 + wander;
}

export function terrainHeight(x: number, z: number): number {
  const inland = shoreline(x) - z;
  const far = z - 1250 - noise(x, 9, 300, 5) * 260;
  const land = Math.max(inland, far);
  const bank = -7 + smoothstep(-14, 5, land) * 6.85;
  const rise = smoothstep(60, 1100, land);
  const ridge = 0.5 + noise(x, z, 420, 7) * 0.95;
  const detail = noise(x, z, 60, 8) * 16 * smoothstep(80, 400, land);
  return bank + rise * Math.max(0, ridge) * 250 + detail * rise + smoothstep(30, 160, land) * 3;
}

export function buildSite(mesher: Mesher): Placements {
  const rng = createRng(7);
  const { quayHalfWidth: w, quayFront: front, quayRear: rear } = SITE;

  const bollardLight = (p: Vec3) => {
    let sum = 0;
    for (const [bx, bz] of BOLLARDS) {
      const r2 = (p[0] - bx) ** 2 + (p[2] - bz) ** 2;
      if (r2 < 60) sum += 0.5 / (r2 * 0.6 + 0.6);
    }
    // Spill from the lobby.
    if (Math.abs(p[0]) < 22 && p[2] > 4) {
      const edge = smoothstep(22, 13, Math.abs(p[0]));
      sum += (edge * 0.75) / (1 + ((p[2] - 5) / 4) ** 2);
    }
    return sum;
  };
  const lit = { threshold: 0.02, light: bollardLight };

  // Quay deck: finer near the tower where contact shade and lamp light matter.
  mesher.quad(PAVING, [-w, 0, rear + 14], [2 * w, 0, 0], [0, 0, -14], { color: STONE, cell: 2.5 });
  mesher.quad(PAVING, [-w, 0, front], [2 * w, 0, 0], [0, 0, -(front - rear - 14)], { color: STONE, cell: 1, ...lit });
  mesher.quad(CONCRETE, [-w, -4, front], [2 * w, 0, 0], [0, 4, 0], { color: KERB, cell: 2 });
  mesher.quad(CONCRETE, [-w, -4, rear], [0, 0, front - rear], [0, 4, 0], { color: KERB, cell: 4 });
  mesher.quad(CONCRETE, [w, -4, front], [0, 0, rear - front], [0, 4, 0], { color: KERB, cell: 4 });
  mesher.box(CONCRETE, [-w, 0, front - 0.45], [-15, 0.16, front + 0.05], { color: KERB, cell: 2 });
  mesher.box(CONCRETE, [7, 0, front - 0.45], [w, 0.16, front + 0.05], { color: KERB, cell: 2 });

  // Steps into the water, and a cedar bathing deck beside them.
  for (let i = 0; i < 7; i++) {
    const top = -0.3 * (i + 1) + 0.15;
    mesher.box(CONCRETE, [-15, -4, front + i * 0.75], [7, top, front + (i + 1) * 0.75], { color: KERB, cell: 1.4 });
  }
  mesher.box({ material: 'Timber' }, [16, -0.95, front + 0.05], [34, -0.72, front + 7], { cell: 2 });
  for (const x of [17, 25, 33]) {
    mesher.box({ material: 'Bronze' }, [x, -4, front + 6.4], [x + 0.2, -0.2, front + 6.6], {});
  }

  for (const [x0, z0, x1, z1] of BEDS) {
    const t = 0.3;
    const h = 0.48;
    const o = { color: KERB, cell: 1.6, ...lit };
    mesher.box(CONCRETE, [x0, 0, z0], [x1, h, z0 + t], o);
    mesher.box(CONCRETE, [x0, 0, z1 - t], [x1, h, z1], o);
    mesher.box(CONCRETE, [x0, 0, z0 + t], [x0 + t, h, z1 - t], o);
    mesher.box(CONCRETE, [x1 - t, 0, z0 + t], [x1, h, z1 - t], o);
    mesher.quad({ material: 'Terrain' }, [x0 + t, h - 0.1, z1 - t], [x1 - x0 - 2 * t, 0, 0], [0, 0, -(z1 - z0 - 2 * t)], {
      color: linear('#4c4a38'),
      cell: 4,
    });
  }

  // Benches facing the water, with a lamp strip beneath.
  for (const x of [-56, -44, -32, 30, 42, 54]) {
    mesher.box({ material: 'Timber' }, [x, 0.38, 17.2], [x + 4.2, 0.47, 17.9], { cell: 1 });
    mesher.box(CONCRETE, [x + 0.3, 0, 17.35], [x + 3.9, 0.38, 17.75], { color: KERB, cell: 1 });
  }
  for (const [x, z] of BOLLARDS) {
    if (x > -15 && x < 7) continue;
    mesher.box({ material: 'Bronze' }, [x - 0.06, 0, z - 0.06], [x + 0.06, 0.95, z + 0.06], {});
    mesher.box({ material: 'Interior' }, [x - 0.065, 0.74, z - 0.065], [x + 0.065, 0.88, z + 0.065], {
      color: linear('#f0e6d2'),
      light: () => 9,
      threshold: 0.02,
    });
  }

  houses(mesher, rng);
  terrain(mesher);
  return plant(rng);
}

/** Small gabled houses along the shore, for scale by day and lights by night. */
function houses(mesher: Mesher, rng: () => number): void {
  const tag: Tag = { material: 'Interior' };
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * between(rng, 130, 760);
    const z = shoreline(x) - between(rng, 26, 120);
    const y = terrainHeight(x, z) - 1;
    const w = between(rng, 8, 15);
    const d = between(rng, 7, 10);
    const h = between(rng, 4.5, 7.5);
    const wall = linear(pick(rng, ['#d9d6cc', '#c2b8a6', '#8f9a9b', '#e2ddd0', '#a58d78']));
    mesher.box(tag, [x, y, z], [x + w, y + h, z + d], { color: wall, cell: 100, skip: ['-y', '+y'] });
    const roof = linear(pick(rng, ['#54585a', '#6b5a50', '#474c4f']));
    const rise = d * 0.36;
    const slope = Math.hypot(d / 2, rise);
    const ny = d / 2 / slope;
    const nz = rise / slope;
    const ridge = y + h + rise;
    const xa = x - 0.4;
    const xb = x + w + 0.4;
    const mid = z + d / 2;
    mesher.raw(tag, {
      position: [xa, y + h, z + d, xb, y + h, z + d, xb, ridge, mid, xa, ridge, mid, xb, y + h, z, xa, y + h, z, xa, ridge, mid, xb, ridge, mid],
      normal: [0, ny, nz, 0, ny, nz, 0, ny, nz, 0, ny, nz, 0, ny, -nz, 0, ny, -nz, 0, ny, -nz, 0, ny, -nz],
      uv: new Array(16).fill(0),
      color: Array.from({ length: 8 }, () => roof).flat(),
      index: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7],
    });
    for (const gx of [x, x + w]) {
      const n = gx === x ? -1 : 1;
      mesher.raw(tag, {
        position: [gx, y + h, z, gx, y + h, z + d, gx, ridge, mid],
        normal: [n, 0, 0, n, 0, 0, n, 0, 0],
        uv: new Array(6).fill(0),
        color: [...wall, ...wall, ...wall],
        index: n < 0 ? [0, 1, 2] : [0, 2, 1],
      });
    }
    const threshold = between(rng, 0.1, 1.2);
    for (let k = 0; k < Math.floor(w / 2.6); k++) {
      for (const wy of [y + 1.8, y + 4.4]) {
        if (wy + 1.4 > y + h) continue;
        mesher.quad(tag, [x + 0.9 + k * 2.6, wy, z + d + 0.03], [1.2, 0, 0], [0, 1.4, 0], {
          color: linear('#4a4f50'),
          light: () => 14,
          threshold,
        });
      }
    }
  }
}

function terrain(mesher: Mesher): void {
  const n = 190;
  const span = 2700;
  const axis = (i: number) => {
    const t = (i / n) * 2 - 1;
    return Math.sign(t) * Math.abs(t) ** 2.1 * span;
  };
  const meadow = linear('#7d8552');
  const wood = linear('#43523a');
  const rock = linear('#8a8576');
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const x = axis(i);
      const z = axis(j);
      const onQuay = Math.abs(x) < SITE.quayHalfWidth - 1 && z > SITE.quayRear + 1 && z < SITE.quayFront + 6;
      const y = onQuay ? -5 : terrainHeight(x, z);
      position.push(x, y, z);
      const e = 6;
      normal.push(
        ...normalize([
          terrainHeight(x - e, z) - terrainHeight(x + e, z),
          2 * e,
          terrainHeight(x, z - e) - terrainHeight(x, z + e),
        ]),
      );
      uv.push(x, -z);
      const land = shoreline(x) - z;
      const trees = smoothstep(-0.2, 0.15, noise(x, z, 110, 12) + smoothstep(120, 500, Math.abs(land)) * 0.5 - 0.1);
      const shore = 1 - smoothstep(-1.2, 0.2, y);
      for (let c = 0; c < 3; c++) {
        const ground = meadow[c] + (wood[c] - meadow[c]) * trees;
        color.push(ground + (rock[c] - ground) * shore);
      }
      if (i < n && j < n) {
        const o = j * (n + 1) + i;
        index.push(o, o + n + 1, o + 1, o + 1, o + n + 1, o + n + 2);
      }
    }
  }
  mesher.raw({ material: 'Terrain' }, { position, normal, uv, color, index });
}

function plant(rng: () => number): Placements {
  const out: Placements = { TreeTall: [], TreeSmall: [], TreeFar: [], Grass: [] };
  const at = (x: number, y: number, z: number, a: number, b: number): Placement => ({
    position: [x, y, z],
    yaw: rng() * Math.PI * 2,
    scale: between(rng, a, b),
  });

  for (const [x, z] of [[-30, 12.8], [-38.5, 12.5], [-47, 13], [-56, 12.6], [31, 12.6], [40, 13], [48.5, 12.5], [57, 12.9]]) {
    out.TreeTall.push(at(x, 0.35, z, 0.85, 1.15));
  }
  for (const [x, z] of [[-28, -7], [-34, -6.6], [-40, -7.3], [28, -7], [34, -6.7], [40.5, -7.2], [-50, -18], [52, -17], [-62, -14], [64, -12]]) {
    out.TreeSmall.push(at(x, 0.3, z, 0.9, 1.3));
  }
  // Woodland behind the quay and along the shore.
  let guard = 0;
  while (out.TreeFar.length < 620 && guard++ < 20000) {
    const x = between(rng, -1, 1) ** 3 * 620 + between(rng, -90, 90);
    const z = shoreline(x) - 18 - rng() ** 1.7 * 420;
    if (Math.abs(x) < 78 && z > -44) continue;
    if (noise(x, z, 60, 33) < -0.12) continue;
    out.TreeFar.push(at(x, terrainHeight(x, z) - 0.3, z, 0.8, 1.7));
  }
  for (const [x0, z0, x1, z1] of BEDS) {
    const count = Math.round((x1 - x0) * (z1 - z0) * 1.7);
    for (let i = 0; i < count; i++) {
      out.Grass.push(at(between(rng, x0 + 0.5, x1 - 0.5), 0.36, between(rng, z0 + 0.5, z1 - 0.5), 0.7, 1.3));
    }
  }
  return out;
}
