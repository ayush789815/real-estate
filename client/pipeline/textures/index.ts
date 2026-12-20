import sharp from 'sharp';
import { cellHash, smoothstep, tileFbm, tileNoise } from '../lib/noise.ts';

export interface PbrSet {
  color: Buffer;
  normal: Buffer;
  /** glTF packing: G roughness, B metalness. */
  surface: Buffer;
}

type Sampler = (u: number, v: number) => { height: number; color: [number, number, number]; roughness: number };

const toWebp = (data: Uint8Array, size: number, quality: number) =>
  sharp(data, { raw: { width: size, height: size, channels: 3 } }).webp({ quality, effort: 5 }).toBuffer();

function normalsFrom(height: Float32Array, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 3);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 3;
      out[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
    }
  }
  return out;
}

async function bakeSet(size: number, strength: number, sample: Sampler, metalness = 0): Promise<PbrSet> {
  const height = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 3);
  const surface = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = sample(x / size, y / size);
      const i = y * size + x;
      height[i] = s.height;
      for (let c = 0; c < 3; c++) color[i * 3 + c] = Math.max(0, Math.min(255, s.color[c] * 255));
      surface[i * 3 + 1] = Math.max(0, Math.min(255, s.roughness * 255));
      surface[i * 3 + 2] = metalness * 255;
    }
  }
  const [c, n, s] = await Promise.all([
    toWebp(color, size, 82),
    toWebp(normalsFrom(height, size, strength), size, 88),
    toWebp(surface, size, 80),
  ]);
  return { color: c, normal: n, surface: s };
}

const grey = (v: number): [number, number, number] => [v, v * 0.992, v * 0.975];

/** Board-marked concrete. One tile is 2.4 m: sixteen boards of 150 mm. */
export const concrete = (size = 1024) =>
  bakeSet(size, 5, (u, v) => {
    const row = v * 16;
    const board = Math.floor(row);
    const f = row - board;
    const edge = smoothstep(0, 0.035, f) * smoothstep(0, 0.035, 1 - f);
    const lift = cellHash(board % 16, 3, 5) - 0.5;
    const grain = tileNoise(u * 6 + lift * 4, v * 160, 6, 160, 11 + (board % 5));
    const cloud = tileFbm(u, v, 3, 3, 5, 21);
    const pore = smoothstep(0.62, 0.8, tileNoise(u * 150, v * 150, 150, 150, 31));
    return {
      height: edge * 0.35 + lift * 0.2 + grain * 0.05 - pore * 0.3,
      color: grey(0.86 + cloud * 0.18 + lift * 0.035 + grain * 0.012 - (1 - edge) * 0.07 - pore * 0.08),
      roughness: 0.78 + cloud * 0.12 + pore * 0.1,
    };
  });

/** Cedar boards. One tile is 1.2 m: ten boards. */
export const timber = (size = 1024) =>
  bakeSet(size, 4, (u, v) => {
    const row = v * 10;
    const board = Math.floor(row);
    const f = row - board;
    const gap = smoothstep(0, 0.06, f) * smoothstep(0, 0.06, 1 - f);
    const tone = cellHash(board, 7, 2);
    const warp = tileFbm(u, v, 2, 10, 3, 60 + board) * 0.35;
    const ring = Math.sin((f + warp) * 26 + tone * 9) * 0.5 + 0.5;
    const fibre = tileNoise(u * 8, v * 260, 8, 260, 71);
    const shade = (0.72 + tone * 0.22 + ring * 0.1 + fibre * 0.07) * (0.35 + 0.65 * gap);
    return {
      height: gap * 0.9 + fibre * 0.1 + ring * 0.05,
      color: [shade, shade * 0.78, shade * 0.56],
      roughness: 0.6 + fibre * 0.08,
    };
  });

/** Patinated bronze sheet: vertical brushing, mottled oxide, folded seams. One tile is 2.2 m. */
export const bronze = (size = 1024) =>
  bakeSet(size, 3, (u, v) => {
    const seam = u * 4 - Math.floor(u * 4);
    const fold = smoothstep(0, 0.012, Math.min(seam, 1 - seam));
    const brushed = tileNoise(u * 240, v * 5, 240, 5, 141);
    const patina = tileFbm(u, v, 3, 2, 6, 151);
    const run = tileFbm(u, v, 22, 2, 4, 161);
    const tone = (0.84 + patina * 0.13 + run * 0.035 + brushed * 0.02) * (0.55 + 0.45 * fold);
    return {
      height: fold * 0.9 + patina * 0.12 + brushed * 0.012,
      color: [tone, tone * (0.98 - patina * 0.04), tone * (0.95 - patina * 0.08)],
      roughness: 0.38 - patina * 0.16 + run * 0.06 + brushed * 0.03,
    };
  }, 0.9);

/** Honed stone in running bond. One tile is 3.6 m: 1200 x 600 slabs. */
export const paving = (size = 1024) =>
  bakeSet(size, 4, (u, v) => {
    const row = Math.floor(v * 6);
    const fy = v * 6 - row;
    const shifted = u * 3 + (row % 2) * 0.5;
    const column = Math.floor(shifted) % 3;
    const fx = shifted - Math.floor(shifted);
    const joint =
      smoothstep(0.002, 0.007, Math.min(fx, 1 - fx)) * smoothstep(0.004, 0.014, Math.min(fy, 1 - fy));
    const tone = cellHash(column, row, 9) - 0.5;
    const cloud = tileFbm(u, v, 5, 5, 6, 81);
    const fleck = tileNoise(u * 220, v * 220, 220, 220, 91);
    const value = 0.82 + tone * 0.13 + cloud * 0.16 + fleck * 0.045;
    return {
      height: joint * 0.8 + cloud * 0.12 + fleck * 0.04,
      color: grey(value * (0.5 + 0.5 * joint)),
      roughness: 0.58 + cloud * 0.35 + (1 - joint) * 0.3,
    };
  });

/** Calm open water: crossing swells with fine ripple. */
export async function waterNormals(size = 512): Promise<Buffer> {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      height[y * size + x] = tileFbm(u, v, 4, 7, 5, 101) + 0.5 * tileFbm(u, v, 9, 5, 4, 131);
    }
  }
  return toWebp(normalsFrom(height, size, 9), size, 90);
}

/** A spray of leaves on an alpha card. */
export async function leafCard(size = 512): Promise<Buffer> {
  const leaves: string[] = [];
  const leaf = (x: number, y: number, angle: number, scale: number, tone: number) => {
    const l = Math.round(70 + tone * 30);
    leaves.push(
      `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
        <path d="M0 0 C 16 -14 20 -42 0 -72 C -20 -42 -16 -14 0 0Z" fill="hsl(80 6% ${l}%)"/>
        <path d="M0 -4 L0 -62" stroke="hsl(70 10% ${l - 14}%)" stroke-width="2"/></g>`,
    );
  };
  const twig = (x0: number, y0: number, x1: number, y1: number, count: number, scale: number) => {
    leaves.push(`<path d="M${x0} ${y0} L${x1} ${y1}" stroke="#8d8a80" stroke-width="4"/>`);
    const heading = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI + 90;
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / count;
      const side = i % 2 ? 1 : -1;
      const tone = cellHash(i, Math.round(x1), 4);
      leaf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, heading + side * (38 + tone * 34), scale * (0.8 + tone * 0.5), tone);
    }
    leaf(x1, y1, heading, scale, 0.8);
  };
  twig(256, 490, 256, 70, 12, 1.15);
  twig(256, 380, 92, 210, 9, 1.05);
  twig(256, 350, 420, 190, 9, 1.05);
  twig(256, 440, 80, 390, 7, 1);
  twig(256, 430, 432, 372, 7, 1);
  twig(256, 250, 150, 78, 7, 1);
  twig(256, 240, 366, 80, 7, 1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${leaves.join('')}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Give clear pixels a leaf colour so mipmaps don't pull in a dark fringe.
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) data[i] = data[i + 1] = data[i + 2] = 200;
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 85, alphaQuality: 90, exact: true })
    .toBuffer();
}
