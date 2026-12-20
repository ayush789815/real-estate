/** Gradient noise that tiles with an integer period on each axis. */
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

export function tileNoise(x: number, y: number, px: number, py: number, seed = 1): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const dot = (ix: number, iy: number, dx: number, dy: number) => {
    const a = hash(mod(ix, px), mod(iy, py), seed) * Math.PI * 2;
    return Math.cos(a) * dx + Math.sin(a) * dy;
  };
  const u = fade(xf);
  const v = fade(yf);
  const a = dot(xi, yi, xf, yf);
  const b = dot(xi + 1, yi, xf - 1, yf);
  const c = dot(xi, yi + 1, xf, yf - 1);
  const d = dot(xi + 1, yi + 1, xf - 1, yf - 1);
  return (a + (b - a) * u + (c + (d - c) * u - (a + (b - a) * u)) * v) * 1.4;
}

/** Fractal sum. `u`, `v` run 0..1 across the tile; `fx`, `fy` are whole cell counts. */
export function tileFbm(u: number, v: number, fx: number, fy: number, octaves: number, seed = 1): number {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    const px = fx << i;
    const py = fy << i;
    sum += amp * tileNoise(u * px, v * py, px, py, seed + i * 17);
    amp *= 0.5;
  }
  return sum;
}

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const cellHash = hash;
