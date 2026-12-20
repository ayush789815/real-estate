import { remains, type ApartmentPlan, type Item, type Rect } from './plan.ts';

export interface Solid {
  area: Rect;
  kind: 'wall' | 'glass' | 'railing' | 'item';
  item?: Item;
}

/**
 * Everything on a plan that stops a person, cut open at the doorways. The front
 * door stays shut, so it is as solid as the wall around it.
 */
export function solids(plan: ApartmentPlan): Solid[] {
  const out: Solid[] = [];
  const cut = (area: Rect, kind: Solid['kind'], gaps: readonly Rect[]) => {
    const [x0, z0, x1, z1] = area;
    const along = x1 - x0 > z1 - z0;
    const holes = gaps
      .filter((g) => g[0] < x1 && g[2] > x0 && g[1] < z1 && g[3] > z0)
      .map((g) => (along ? ([g[0], g[2]] as const) : ([g[1], g[3]] as const)));
    for (const [a, b] of along ? remains(x0, x1, holes) : remains(z0, z1, holes)) {
      out.push({ kind, area: along ? [a, z0, b, z1] : [x0, a, x1, b] });
    }
  };
  const open = plan.doorways.filter((d) => !d.rooms.includes('Outside')).map((d) => d.gap);
  for (const wall of plan.walls) cut(wall, 'wall', open);
  for (const pane of plan.glass) cut(pane, 'glass', open);
  for (const area of plan.railings) out.push({ kind: 'railing', area });
  for (const item of plan.items) if (!item.walkable) out.push({ kind: 'item', area: item.area, item });
  return out;
}
