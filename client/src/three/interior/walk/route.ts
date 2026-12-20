import { BODY, isClear, type Ground } from './collision.ts';

type Point = readonly [x: number, z: number];

const CELL = 0.1;
/** Routes keep this much further from things than a person has to. */
const COMFORT = BODY + 0.03;
/** How far from the chosen point a route may end, when that point is a wall or a sofa. */
const CLOSE = 1.3;

interface Grid {
  x0: number;
  z0: number;
  width: number;
  height: number;
  free: Uint8Array;
}

const grids = new WeakMap<Ground, Grid>();

function gridOf(ground: Ground): Grid {
  const known = grids.get(ground);
  if (known) return known;
  const x0 = Math.min(...ground.floor.map((r) => r[0]));
  const z0 = Math.min(...ground.floor.map((r) => r[1]));
  const width = Math.ceil((Math.max(...ground.floor.map((r) => r[2])) - x0) / CELL) + 1;
  const height = Math.ceil((Math.max(...ground.floor.map((r) => r[3])) - z0) / CELL) + 1;
  const free = new Uint8Array(width * height);
  for (let i = 0; i < free.length; i++) {
    free[i] = isClear(ground, x0 + (i % width) * CELL, z0 + Math.floor(i / width) * CELL, COMFORT) ? 1 : 0;
  }
  const grid = { x0, z0, width, height, free };
  grids.set(ground, grid);
  return grid;
}

/** Whether someone can walk straight from a to b without touching anything. */
function straight(ground: Ground, a: Point, b: Point): boolean {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
  for (let i = 1; i <= steps; i++) {
    if (!isClear(ground, a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps, BODY + 0.01)) return false;
  }
  return true;
}

/**
 * The way from one point to another around walls and furniture, as corners to
 * walk to in turn. Ends as near as possible when the goal itself can't be stood
 * on, and is null when nothing near it can be reached.
 */
export function route(ground: Ground, from: Point, to: Point): Point[] | null {
  const { x0, z0, width, height, free } = gridOf(ground);
  const at = (cell: number): Point => [x0 + (cell % width) * CELL, z0 + Math.floor(cell / width) * CELL];
  const far = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);

  // Begin at the free cells around the visitor, who may stand closer to a wall than routes do.
  const cost = new Float64Array(width * height).fill(Infinity);
  const back = new Int32Array(width * height).fill(-1);
  const queue: number[][] = [];
  const add = (cell: number, value: number, previous: number) => {
    if (!free[cell] || value >= cost[cell]) return;
    cost[cell] = value;
    back[cell] = previous;
    (queue[Math.floor(value / CELL)] ??= []).push(cell);
  };
  for (let cell = 0; cell < free.length; cell++) {
    const d = far(at(cell), from);
    if (d < 0.35) add(cell, d, -1);
  }
  for (let level = 0; level < queue.length; level++) {
    const cells = queue[level] ?? [];
    for (let k = 0; k < cells.length; k++) {
      const cell = cells[k];
      const [i, j] = [cell % width, Math.floor(cell / width)];
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if ((!di && !dj) || i + di < 0 || i + di >= width || j + dj < 0 || j + dj >= height) continue;
          // No slipping diagonally between two things that touch.
          if (di && dj && !(free[cell + di] && free[cell + dj * width])) continue;
          add(cell + di + dj * width, cost[cell] + CELL * (di && dj ? Math.SQRT2 : 1), cell);
        }
      }
    }
  }

  let end = -1;
  let least = CLOSE;
  for (let cell = 0; cell < free.length; cell++) {
    if (cost[cell] === Infinity) continue;
    const d = far(at(cell), to);
    if (d >= least) continue;
    least = d;
    end = cell;
  }
  if (end < 0) return null;

  const cells: Point[] = [];
  for (let cell = end; cell >= 0; cell = back[cell]) cells.unshift(at(cell));
  if (isClear(ground, to[0], to[1], COMFORT) && straight(ground, cells.at(-1)!, to)) cells.push(to);

  // Keep only the corners: from each point, skip ahead to the furthest one in a straight line.
  const corners: Point[] = [];
  let here = from;
  for (let i = 0; i < cells.length; ) {
    let next = i;
    for (let k = cells.length - 1; k > i; k--) {
      if (!straight(ground, here, cells[k])) continue;
      next = k;
      break;
    }
    here = cells[next];
    corners.push(here);
    i = next + 1;
  }
  return corners;
}
