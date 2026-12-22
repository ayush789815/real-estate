import { Box3, Vector3, type Object3D } from 'three';
import { detailsOf } from '../../../data/apartments/details.ts';
import type { ApartmentPlan, Rect } from '../../../data/apartments/plan.ts';
import { solids } from '../../../data/apartments/solids.ts';
import type { Spot } from './SpotField.ts';

/** Named objects from the room files that are loaded. */
export interface Found {
  item: ReadonlyMap<string, Object3D>;
  hotspot: ReadonlyMap<string, Object3D>;
  door: ReadonlyMap<string, Object3D>;
}

const boxOver = ([x0, z0, x1, z1]: Rect, low: number, high: number) => new Box3(new Vector3(x0, low, z0), new Vector3(x1, high, z1));

const boxOf = (object: Object3D) => {
  object.updateWorldMatrix(true, true);
  return new Box3().setFromObject(object);
};

/** Everything with something to say in the rooms that are loaded: places from the model, or from our own data for windows. */
export function readSpots(plan: ApartmentPlan, floor: number, loaded: ReadonlySet<string>, { item, hotspot }: Found): Spot[] {
  const spots: Spot[] = [];
  for (const detail of detailsOf(plan)) {
    if (!loaded.has(detail.room)) continue;
    const model = item.get(detail.id);
    const box = model ? boxOf(model) : detail.at ? boxOver(detail.at.area, floor + detail.at.low, floor + detail.at.high) : null;
    // An artist may not have made it yet.
    if (!box || box.isEmpty()) continue;
    const marker = box.getCenter(new Vector3());
    const placed = hotspot.get(detail.id);
    if (placed) {
      placed.updateWorldMatrix(true, false);
      placed.getWorldPosition(marker);
    } else marker.y = detail.at ? Math.min(box.max.y, floor + 1.4) : Math.min(box.max.y + 0.15, floor + 1.4);
    spots.push({ detail, box, marker });
  }
  return spots;
}

/** What nobody sees through: the plan's walls, and doors however the model has them standing. */
export const readWalls = (plan: ApartmentPlan, floor: number, height: number, { door }: Pick<Found, 'door'>): Box3[] => [
  ...solids(plan).filter((s) => s.kind === 'wall').map((s) => boxOver(s.area, floor, floor + height)),
  ...[...door].filter(([id]) => plan.doorways.find((d) => d.id === id)?.kind !== 'sliding').map(([, leaf]) => boxOf(leaf)),
];
