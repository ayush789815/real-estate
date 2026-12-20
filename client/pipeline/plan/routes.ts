import type { ApartmentPlan, Rect } from '../../src/data/apartments/plan.ts';

/** Grid used to check that people can walk through a plan. */
const CELL = 0.05;

const inside = (x: number, z: number, [x0, z0, x1, z1]: Rect) => x > x0 && x < x1 && z > z0 && z < z1;

/**
 * The narrowest point on the widest route from the front door to each room, in
 * metres. A room nobody can reach is missing from the result.
 */
export function widestRoutes(plan: ApartmentPlan): Map<string, number> {
  const all = [...plan.walls, ...plan.railings];
  const x0 = Math.min(...all.map((r) => r[0])) - CELL;
  const z0 = Math.min(...all.map((r) => r[1])) - CELL;
  const w = Math.ceil((Math.max(...all.map((r) => r[2])) - x0) / CELL) + 1;
  const h = Math.ceil((Math.max(...all.map((r) => r[3]), ...plan.glass.map((r) => r[3])) - z0) / CELL) + 1;
  const doors = plan.doorways.filter((d) => d.rooms[1] !== 'Outside').map((d) => d.gap);
  const floors = plan.rooms.flatMap((r) => r.area);
  const solid = plan.items.filter((i) => !i.walkable).map((i) => i.area);

  // Distance from every cell to the nearest thing in the way.
  const blocked: number[] = [];
  const clear = new Float32Array(w * h).fill(Infinity);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * CELL;
      const z = z0 + (j + 0.5) * CELL;
      const open = (floors.some((r) => inside(x, z, r)) || doors.some((r) => inside(x, z, r))) && !solid.some((r) => inside(x, z, r));
      if (open) continue;
      clear[j * w + i] = 0;
      blocked.push(i, j);
    }
  }
  const reach = Math.ceil(0.8 / CELL);
  for (let b = 0; b < blocked.length; b += 2) {
    const [bi, bj] = [blocked[b], blocked[b + 1]];
    for (let j = Math.max(0, bj - reach); j <= Math.min(h - 1, bj + reach); j++) {
      for (let i = Math.max(0, bi - reach); i <= Math.min(w - 1, bi + reach); i++) {
        const d = Math.hypot(i - bi, j - bj) * CELL;
        if (d < clear[j * w + i]) clear[j * w + i] = d;
      }
    }
  }

  // Spread out from the front door, always through the most open cell next.
  const [entry] = plan.doorways.filter((d) => d.rooms[1] === 'Outside');
  const start = Math.round(((entry.gap[0] + entry.gap[2]) / 2 - x0) / CELL) + Math.round((entry.gap[3] + 0.6 - z0) / CELL) * w;
  const best = new Float32Array(w * h);
  const levels: number[][] = Array.from({ length: reach + 2 }, () => []);
  const level = (v: number) => Math.min(reach + 1, Math.floor(v / CELL));
  best[start] = Math.min(clear[start], 0.8);
  levels[level(best[start])].push(start);
  for (let l = levels.length - 1; l > 0; l--) {
    while (levels[l].length) {
      const cell = levels[l].pop()!;
      for (const next of [cell - 1, cell + 1, cell - w, cell + w]) {
        const value = Math.min(best[cell], clear[next]);
        if (value <= best[next]) continue;
        best[next] = value;
        levels[Math.min(l, level(value))].push(next);
      }
    }
  }

  const widths = new Map<string, number>();
  for (const room of plan.rooms) {
    let most = 0;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const x = x0 + (i + 0.5) * CELL;
        const z = z0 + (j + 0.5) * CELL;
        if (room.area.some((r) => inside(x, z, r))) most = Math.max(most, best[j * w + i]);
      }
    }
    if (most > 0) widths.set(room.id, Math.round(most * 2 * 100) / 100);
  }
  return widths;
}
