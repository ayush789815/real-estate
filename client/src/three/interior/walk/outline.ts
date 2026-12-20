import type { Edge } from './collision.ts';

/**
 * Heights above the floor at which a person is stopped: shin, hip and chest.
 * Anything lower can be stepped over, and anything higher walked under.
 */
export const BODY_HEIGHTS = [0.31, 0.93, 1.43];

/**
 * Cuts a model at some heights and returns the cuts as seen from above. Works
 * for any shape, closed or not, so it suits limits drawn by an artist as well
 * as screens and window frames. Positions are x, y, z triples in world metres.
 */
export function outline(position: ArrayLike<number>, index: ArrayLike<number> | null, heights: readonly number[]): Edge[] {
  const edges: Edge[] = [];
  const count = index ? index.length : position.length / 3;
  for (let i = 0; i + 2 < count; i += 3) {
    const corners = [0, 1, 2].map((k) => (index ? index[i + k] : i + k) * 3);
    for (const height of heights) {
      const cut: number[] = [];
      for (let k = 0; k < 3; k++) {
        const [a, b] = [corners[k], corners[(k + 1) % 3]];
        const [ya, yb] = [position[a + 1] - height, position[b + 1] - height];
        if (ya < 0 === yb < 0) continue;
        const t = ya / (ya - yb);
        cut.push(position[a] + (position[b] - position[a]) * t, position[a + 2] + (position[b + 2] - position[a + 2]) * t);
      }
      if (cut.length === 4 && Math.hypot(cut[2] - cut[0], cut[3] - cut[1]) > 1e-5) edges.push(cut as unknown as Edge);
    }
  }
  return edges;
}
