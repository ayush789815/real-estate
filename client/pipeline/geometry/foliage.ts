import { linear, normalize, type Mesher, type Tag, type Vec3 } from '../lib/mesher.ts';
import { between, type Rng } from '../lib/random.ts';

const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

/**
 * A leaf-spray card. Its normals point away from `heart` rather than along the
 * card, so a crown of thousands shades as one soft volume.
 */
export function leafCard(
  mesher: Mesher,
  tag: Tag,
  rng: Rng,
  center: Vec3,
  size: number,
  heart: Vec3,
  color: Vec3,
  visibility: number,
): void {
  const yaw = rng() * Math.PI * 2;
  const pitch = between(rng, -0.9, 0.9);
  const right: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
  const up: Vec3 = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  const h = size / 2;
  const tint = between(rng, 0.78, 1.18);
  const position: number[] = [];
  const normal: number[] = [];
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [a, b] of corners) {
    const p = add(add(center, right, a * h), up, b * h);
    position.push(...p);
    normal.push(...normalize([p[0] - heart[0], p[1] - heart[1] + size * 0.6, p[2] - heart[2]]));
  }
  mesher.raw(tag, {
    position,
    normal,
    uv: [0, 1, 1, 1, 1, 0, 0, 0],
    color: corners.flatMap(() => [color[0] * tint, color[1] * tint, color[2] * tint * 0.95]),
    bake: corners.flatMap(() => [visibility, 0, 2]),
    index: [0, 1, 2, 0, 2, 3],
  });
}

/** Loose planting for a trough or bed: cards scattered through a low box. */
export function shrub(
  mesher: Mesher,
  tag: Tag,
  rng: Rng,
  min: Vec3,
  max: Vec3,
  density: number,
  color: Vec3,
): void {
  const area = (max[0] - min[0]) * (max[2] - min[2]);
  const count = Math.max(3, Math.round(area * density));
  for (let i = 0; i < count; i++) {
    const x = between(rng, min[0], max[0]);
    const z = between(rng, min[2], max[2]);
    const lift = rng();
    const y = min[1] + (max[1] - min[1]) * lift * between(rng, 0.5, 1);
    leafCard(mesher, tag, rng, [x, y, z], between(rng, 0.45, 0.8), [x, min[1] - 0.6, z], color, 0.45 + 0.5 * lift);
  }
}

/** Upright arching blades, used for the ornamental grass on the quay. */
export function grassClump(mesher: Mesher, tag: Tag, rng: Rng, blades: number, height: number): void {
  const base = linear('#5d6b3a');
  const tip = linear('#b9ad77');
  for (let i = 0; i < blades; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 0.2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const h = height * between(rng, 0.55, 1);
    const lean = between(rng, 0.12, 0.55) * h;
    const dir: Vec3 = [Math.cos(a + between(rng, -0.5, 0.5)), 0, Math.sin(a + between(rng, -0.5, 0.5))];
    const side: Vec3 = [-dir[2], 0, dir[0]];
    const width = between(rng, 0.008, 0.016);
    const position: number[] = [];
    const normal: number[] = [];
    const color: number[] = [];
    const bake: number[] = [];
    const index: number[] = [];
    const steps = 4;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const c: Vec3 = [x + dir[0] * lean * t * t, h * t * (1 - 0.14 * t * t), z + dir[2] * lean * t * t];
      const w = width * (1 - t * 0.85);
      position.push(...add(c, side, -w), ...add(c, side, w));
      const n = normalize([dir[0] * 0.5, 0.9, dir[2] * 0.5]);
      normal.push(...n, ...n);
      for (let k = 0; k < 2; k++) {
        color.push(...base.map((b, ci) => b + (tip[ci] - b) * t * t));
        bake.push(0.3 + 0.7 * t, 0, 2);
      }
      if (s < steps) {
        const o = s * 2;
        index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    mesher.raw(tag, { position, normal, uv: new Array(position.length / 3).fill([0.5, 0.5]).flat(), color, bake, index });
  }
}

interface Branch {
  start: Vec3;
  dir: Vec3;
  length: number;
  radius: number;
  level: number;
}

export interface TreeShape {
  height: number;
  spread: number;
  cards: number;
  cardSize: number;
  levels: number;
  leaf: string;
  bark: string;
  /** Stands far off: the same tree with fewer sides to its limbs. */
  distant?: boolean;
}

/** A deciduous tree: tapered limbs grown recursively, leaf cards along the outer twigs. */
export function tree(mesher: Mesher, rng: Rng, shape: TreeShape): void {
  const bark: Tag = { material: 'Bark' };
  const leaves: Tag = { material: 'Foliage' };
  const barkColor = linear(shape.bark);
  const leafColor = linear(shape.leaf);
  const tips: Vec3[] = [];

  const limb = (b: Branch) => {
    const segments = b.level === 0 ? 5 : 3;
    // Never seen from nearer than the quay, a trunk needs only enough sides to look round.
    const sides = shape.distant ? (b.level === 0 ? 5 : 3) : b.level === 0 ? 9 : b.level === 1 ? 6 : 4;
    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    let p = b.start;
    let d = b.dir;
    const points: Vec3[] = [];
    for (let s = 0; s <= segments; s++) {
      points.push(p);
      const t = s / segments;
      const radius = b.radius * (1 - 0.55 * t) * (b.level === 0 && s === 0 ? 1.45 : 1);
      const side = normalize([d[1] + 0.01, -d[0], 0.02]);
      const other: Vec3 = [
        d[1] * side[2] - d[2] * side[1],
        d[2] * side[0] - d[0] * side[2],
        d[0] * side[1] - d[1] * side[0],
      ];
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const n = normalize([
          side[0] * Math.cos(a) + other[0] * Math.sin(a),
          side[1] * Math.cos(a) + other[1] * Math.sin(a),
          side[2] * Math.cos(a) + other[2] * Math.sin(a),
        ]);
        position.push(...add(p, n, radius));
        normal.push(...n);
        uv.push(k / sides, t * b.length);
        if (s < segments && k < sides) {
          const o = s * (sides + 1) + k;
          index.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2);
        }
      }
      d = normalize([
        d[0] + between(rng, -0.16, 0.16),
        d[1] + (b.level === 0 ? 0.1 : 0.06),
        d[2] + between(rng, -0.16, 0.16),
      ]);
      if (s < segments) p = add(p, d, b.length / segments);
    }
    const count = position.length / 3;
    mesher.raw(bark, {
      position,
      normal,
      uv,
      index,
      color: Array.from({ length: count }, () => barkColor).flat(),
      bake: Array.from({ length: count }, () => [b.level === 0 ? 0.75 : 0.5, 0, 2]).flat(),
    });
    if (b.level >= shape.levels - 1) tips.push(...points.slice(1));
    if (b.level >= shape.levels) return;
    const children = b.level === 0 ? 8 : 4;
    for (let c = 0; c < children; c++) {
      const t = b.level === 0 ? 0.38 + (0.62 * (c + 0.4)) / children : 0.35 + (0.65 * (c + 0.5)) / children;
      const origin = points[Math.min(segments, Math.round(t * segments))];
      const angle = c * 2.4 + between(rng, -0.4, 0.4);
      const open = b.level === 0 ? shape.spread * (1.25 - 0.55 * t) : 0.75;
      limb({
        start: origin,
        dir: normalize([
          d[0] * 0.45 + Math.cos(angle) * open,
          b.level === 0 ? 0.62 + 0.4 * t : d[1] * 0.4 + between(rng, 0.05, 0.45),
          d[2] * 0.45 + Math.sin(angle) * open,
        ]),
        length: b.length * (b.level === 0 ? 0.52 - 0.18 * t : 0.6) * between(rng, 0.85, 1.15),
        radius: b.radius * (b.level === 0 ? 0.36 : 0.5),
        level: b.level + 1,
      });
    }
  };

  limb({ start: [0, -0.1, 0], dir: [between(rng, -0.05, 0.05), 1, between(rng, -0.05, 0.05)], length: shape.height * 0.78, radius: shape.height * 0.018, level: 0 });

  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const tip of tips) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i], tip[i]);
    max[i] = Math.max(max[i], tip[i]);
  }
  const heart: Vec3 = [(min[0] + max[0]) / 2, min[1] * 0.6 + max[1] * 0.4, (min[2] + max[2]) / 2];
  const radius = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2;
  for (let i = 0; i < shape.cards; i++) {
    const tip = tips[Math.floor(rng() * tips.length)];
    const j = shape.cardSize * 0.75;
    const c: Vec3 = [tip[0] + between(rng, -j, j), tip[1] + between(rng, -j, j) * 0.7, tip[2] + between(rng, -j, j)];
    const out = Math.min(1, Math.hypot(c[0] - heart[0], c[1] - heart[1], c[2] - heart[2]) / radius);
    const top = (c[1] - min[1]) / (max[1] - min[1] + 0.01);
    leafCard(mesher, leaves, rng, c, shape.cardSize * between(rng, 0.7, 1.25), heart, leafColor, Math.min(1, 0.18 + 0.5 * out * out + 0.34 * top));
  }
}
