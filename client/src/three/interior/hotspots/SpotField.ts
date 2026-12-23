import { Box3, Ray, Vector3 } from 'three';
import type { Detail } from '../../../data/apartments/details.ts';

/** One thing that can be opened, where it stands in the building. */
export interface Spot {
  detail: Detail;
  /** The space it takes up. */
  box: Box3;
  /** Where its marker floats. */
  marker: Vector3;
}

/** Markers show for things this close, in metres. Whatever has a marker can be clicked, and nothing else. */
export const NEAR = 4;
/** Half the width of what a fingertip can hit, in pixels. */
const FINGER = 24;
/** Boxes touch their neighbours; this much of them doesn't count as being in the way. Less than half a door. */
const SLACK = 0.01;

const ray = new Ray();
const sight = new Ray();
const block = new Vector3();
const hit = new Vector3();
const toMarker = new Vector3();
const thin = new Box3();

/**
 * Everything that can be opened in a home, and what can hide it: plain boxes
 * around walls, doors and furniture. Testing those instead of the furniture's
 * own triangles costs next to nothing, however detailed the rooms become.
 */
export class SpotField {
  spots: readonly Spot[] = [];
  private walls: readonly Box3[] = [];
  /** Can be opened from where the visitor stands now. */
  private shown: Spot[] = [];

  fill(spots: readonly Spot[], walls: readonly Box3[]): void {
    this.spots = spots;
    this.walls = walls;
    this.shown = this.shown.filter((s) => spots.includes(s));
  }

  get(id: string | null): Spot | undefined {
    return this.spots.find((s) => s.detail.id === id);
  }

  /** What can be opened by someone whose eyes are here, nearest first. */
  look(eye: Vector3): readonly Spot[] {
    const far = (s: Spot) => Math.hypot(s.marker.x - eye.x, s.marker.z - eye.z);
    this.shown = this.spots.filter((s) => far(s) <= NEAR && !this.hidden(eye, s.marker, s)).sort((a, b) => far(a) - far(b));
    return this.shown;
  }

  /** Whether someone whose eyes are here sees its marker. */
  sees(eye: Vector3, spot: Spot): boolean {
    return !this.hidden(eye, spot.marker, spot);
  }

  /** Nothing can be opened for now. */
  rest(): void {
    this.shown = [];
  }

  /**
   * What someone points at along a ray: a marker first, then the thing itself.
   * Windows and balconies answer only to their marker, because people point
   * through them to walk outside. `perPixel` is the angle one pixel covers.
   */
  pick(origin: Vector3, direction: Vector3, perPixel: number): Spot | null {
    ray.set(origin, direction);
    let best: Spot | null = null;
    // Markers can be close together: the one meant is the one nearest the finger, not nearest the visitor.
    let least = perPixel * FINGER;
    for (const spot of this.shown) {
      const off = toMarker.copy(spot.marker).sub(origin).angleTo(direction);
      if (off <= least) [best, least] = [spot, off];
    }
    if (best) return best;
    least = Infinity;
    for (const spot of this.shown) {
      if (spot.detail.at || !ray.intersectBox(spot.box, hit)) continue;
      const distance = hit.distanceTo(origin);
      if (distance >= least || this.hidden(origin, hit, spot)) continue;
      [best, least] = [spot, distance];
    }
    return best;
  }

  /** Whether a wall, a door or something else stands between two points. */
  private hidden(from: Vector3, to: Vector3, own: Spot): boolean {
    const length = from.distanceTo(to);
    sight.origin.copy(from);
    sight.direction.copy(to).sub(from).divideScalar(length || 1);
    const blocks = (box: Box3) => {
      thin.copy(box).expandByScalar(-SLACK);
      if (thin.isEmpty() || thin.containsPoint(from)) return false;
      return sight.intersectBox(thin, block) !== null && block.distanceTo(from) < length - 2 * SLACK;
    };
    return this.walls.some(blocks) || this.spots.some((s) => s !== own && !s.detail.at && blocks(s.box));
  }
}
