import { linear, type Mesher, type SurfaceOptions, type Tag, type Vec3 } from '../lib/mesher.ts';
import { between, pick, type Rng } from '../lib/random.ts';

const WARM_WHITE = linear('#e9e3d8');
const PLASTER = linear('#d9d3c6');
const CLAY = linear('#b08d73');
const INK = linear('#2b444c');
const OAK = linear('#9c7a55');
const WALNUT = linear('#5b4231');
const LINEN = linear('#e4ddcf');
const CHARCOAL = linear('#34383a');
const FABRICS = ['#8b9696', '#b4a68f', '#4d6468', '#a5714d', '#c9c3b6'].map(linear);
const ART = ['#2f5560', '#b5643c', '#c9a45c', '#45574a', '#8e3f34'].map(linear);

interface Lamp {
  at: Vec3;
  power: number;
}

export interface RoomSpec {
  floor: number;
  home?: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  height: number;
  /** Side walls can stop short of the front where the corner is glazed. */
  leftTo?: number;
  rightTo?: number;
  rearWindows?: boolean;
  kind: 'living' | 'bedroom' | 'rear' | 'lobby';
  ceiling?: boolean;
}

/** Direct light from a room's lamps plus an even bounce term. */
export function lampLight(lamps: Lamp[], fill: number) {
  return (p: Vec3, n: Vec3) => {
    let sum = fill;
    for (const lamp of lamps) {
      const d: Vec3 = [lamp.at[0] - p[0], lamp.at[1] - p[1], lamp.at[2] - p[2]];
      const r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      const cos = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / Math.sqrt(r2 + 1e-4);
      sum += (lamp.power * Math.max(0, cos * 0.85 + 0.15)) / (r2 + 0.35);
    }
    return Math.min(sum, 3.2);
  };
}

/**
 * A furnished room seen through glass. Lamp light is baked per vertex with a
 * per-room switch-on time, so the façade lights up one window at a time for
 * the cost of a single draw call and no real-time lights.
 */
export function room(mesher: Mesher, rng: Rng, spec: RoomSpec): void {
  const { floor, home, x0, x1, z0, z1, y, height } = spec;
  const tag: Tag = { material: 'Interior', floor, home };
  const above: Tag = { material: 'Interior', floor: floor + 1 };
  const w = x1 - x0;
  const d = z1 - z0;
  const lit = spec.kind === 'lobby' || rng() > 0.17;
  const threshold = spec.kind === 'lobby' ? 0.02 : lit ? between(rng, 0.08, 0.92) : 2;

  const lamps: Lamp[] = [];
  const top = y + height;
  if (spec.kind === 'bedroom') {
    lamps.push({ at: [x0 + w * 0.5, y + 1.1, z0 + 0.7], power: 1.6 }, { at: [x0 + w * 0.5, top - 0.5, z0 + d * 0.5], power: 1.2 });
  } else {
    const count = Math.max(1, Math.round(w / 3));
    for (let i = 0; i < count; i++) {
      lamps.push({ at: [x0 + (w * (i + 0.5)) / count, top - 0.45, z0 + d * between(rng, 0.35, 0.6)], power: between(rng, 1.8, 2.8) });
    }
    lamps.push({ at: [x0 + 0.8, y + 1.5, z0 + 0.8], power: 1.3 });
  }
  for (const lamp of lamps) mesher.lamps.push({ floor, home, room: `${spec.kind}${Math.round(x0)}${z0 < 0 ? 'r' : ''}`, at: lamp.at, power: lamp.power, threshold });
  const light = lampLight(lamps, 0.16);
  const surface = (color: Vec3): SurfaceOptions => ({ color, light, threshold, cell: 1 });
  const solid = (min: Vec3, max: Vec3, color: Vec3, cell = 0.9) =>
    mesher.box(tag, min, max, { color, light, threshold, cell });

  const wall = spec.kind === 'lobby' ? PLASTER : pick(rng, [WARM_WHITE, WARM_WHITE, PLASTER, CLAY, INK]);
  // Floor, ceiling and walls, all facing into the room.
  mesher.quad(tag, [x0, y, z1], [w, 0, 0], [0, 0, -d], surface(spec.kind === 'rear' ? PLASTER : OAK));
  if (spec.ceiling !== false) {
    mesher.quad(above, [x0, top, z0], [w, 0, 0], [0, 0, d], { ...surface(WARM_WHITE), threshold });
  }
  if (!spec.rearWindows) mesher.quad(tag, [x0, y, z0], [w, 0, 0], [0, height, 0], surface(wall));
  else mesher.quad(tag, [x1, y, z1], [-w, 0, 0], [0, height, 0], surface(WARM_WHITE));
  const leftEnd = spec.leftTo ?? z1;
  const rightEnd = spec.rightTo ?? z1;
  if (leftEnd > z0) mesher.quad(tag, [x0, y, leftEnd], [0, 0, -(leftEnd - z0)], [0, height, 0], surface(WARM_WHITE));
  if (rightEnd > z0) mesher.quad(tag, [x1, y, z0], [0, 0, rightEnd - z0], [0, height, 0], surface(WARM_WHITE));

  const glow = (min: Vec3, max: Vec3, strength: number) =>
    mesher.box(tag, min, max, { color: LINEN, light: () => strength, threshold, glow: true });

  if (spec.kind === 'living') {
    const fabric = pick(rng, FABRICS);
    const sx = between(rng, x0 + 0.8, x0 + w * 0.35);
    const sz = z0 + between(rng, 2.2, 3.1);
    const sl = between(rng, 2.3, 2.9);
    solid([sx, y + 0.12, sz], [sx + sl, y + 0.42, sz + 0.95], fabric);
    solid([sx, y + 0.42, sz], [sx + sl, y + 0.8, sz + 0.24], fabric);
    solid([sx, y + 0.42, sz + 0.24], [sx + 0.2, y + 0.62, sz + 0.95], fabric);
    solid([sx + sl - 0.2, y + 0.42, sz + 0.24], [sx + sl, y + 0.62, sz + 0.95], fabric);
    solid([sx + 0.5, y + 0.3, sz + 1.55], [sx + 1.7, y + 0.36, sz + 2.2], WALNUT);
    solid([sx + 0.6, y, sz + 1.65], [sx + 1.6, y + 0.3, sz + 2.1], CHARCOAL);
    solid([sx - 0.2, y + 0.005, sz + 0.3], [sx + sl + 0.2, y + 0.02, sz + 2.8], LINEN);
    // Dining table beneath a pendant.
    const tx = x1 - between(rng, 2.5, 2.9);
    const tz = z0 + between(rng, 2, 3.2);
    solid([tx, y + 0.71, tz], [tx + 1.9, y + 0.76, tz + 0.95], WALNUT);
    for (const [a, b] of [[0.1, 0.1], [1.74, 0.1], [0.1, 0.79], [1.74, 0.79]]) {
      solid([tx + a, y, tz + b], [tx + a + 0.06, y + 0.71, tz + b + 0.06], WALNUT);
    }
    for (let i = 0; i < 3; i++) {
      for (const side of [-0.55, 1.05]) {
        const cx = tx + 0.15 + i * 0.6;
        solid([cx, y + 0.42, tz + side], [cx + 0.44, y + 0.47, tz + side + 0.44], fabric);
        const back = side < 0 ? tz + side : tz + side + 0.4;
        solid([cx, y + 0.47, back], [cx + 0.44, y + 0.84, back + 0.04], fabric);
        solid([cx + 0.2, y, tz + side + 0.2], [cx + 0.24, y + 0.42, tz + side + 0.24], CHARCOAL);
      }
    }
    solid([tx + 0.94, top - 1.15, tz + 0.46], [tx + 0.96, top, tz + 0.48], CHARCOAL);
    glow([tx + 0.6, top - 1.32, tz + 0.3], [tx + 1.3, top - 1.15, tz + 0.65], 9);
    // Kitchen run and shelving on the back wall.
    solid([x1 - 3.4, y, z0 + 0.01], [x1 - 0.1, y + 0.9, z0 + 0.62], pick(rng, [INK, WALNUT, LINEN]));
    solid([x1 - 3.4, y + 1.5, z0 + 0.01], [x1 - 0.1, y + 2.3, z0 + 0.36], OAK);
    glow([x1 - 3.3, y + 1.46, z0 + 0.1], [x1 - 0.2, y + 1.49, z0 + 0.16], 7);
    const aw = between(rng, 1, 1.7);
    solid([x0 + 0.9, y + 1.1, z0 + 0.01], [x0 + 0.9 + aw, y + 2.2, z0 + 0.05], pick(rng, ART));
  } else if (spec.kind === 'bedroom') {
    const cx = (x0 + x1) / 2;
    const cover = pick(rng, FABRICS);
    solid([cx - 0.95, y + 0.15, z0 + 0.1], [cx + 0.95, y + 0.5, z0 + 2.2], LINEN);
    solid([cx - 0.97, y + 0.5, z0 + 0.8], [cx + 0.97, y + 0.56, z0 + 2.22], cover);
    solid([cx - 1.1, y, z0 + 0.01], [cx + 1.1, y + 1.15, z0 + 0.1], WALNUT);
    for (const side of [-1.5, 1.12]) {
      solid([cx + side, y, z0 + 0.1], [cx + side + 0.4, y + 0.45, z0 + 0.5], WALNUT);
      glow([cx + side + 0.1, y + 0.62, z0 + 0.2], [cx + side + 0.3, y + 0.86, z0 + 0.4], 8);
    }
  } else if (spec.kind === 'lobby') {
    for (let i = 0; i < Math.floor(w / 3); i++) {
      const lx = x0 + 1.5 + i * 3;
      solid([lx - 0.01, top - 1.4, z0 + 2.4], [lx + 0.01, top, z0 + 2.42], CHARCOAL);
      glow([lx - 0.16, top - 1.75, z0 + 2.25], [lx + 0.16, top - 1.4, z0 + 2.57], 8);
    }
  }
}

/** Full-height linen, gathered into folds. */
export function curtain(
  mesher: Mesher,
  rng: Rng,
  tag: Tag,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  threshold: number,
): void {
  const steps = Math.max(8, Math.round((x1 - x0) * 14));
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const bake: number[] = [];
  const index: number[] = [];
  const phase = rng() * 6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * steps * 0.85 + phase;
    const slope = Math.cos(a) * 0.9;
    const l = Math.hypot(slope, 1);
    for (const [k, y] of [y0, y1].entries()) {
      position.push(x0 + (x1 - x0) * t, y, z + Math.sin(a) * 0.05);
      normal.push(-slope / l, 0, 1 / l);
      uv.push(t, k);
      color.push(...LINEN);
      bake.push(0.4, 0.75, threshold);
    }
    if (i < steps) {
      const o = i * 2;
      index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
  }
  mesher.raw(tag, { position, normal, uv, color, bake, index });
}
