import { MathUtils, type PerspectiveCamera } from 'three';
import type { Spot } from '@/three/interior/hotspots/SpotField';
import { EYE } from './lens';

/** How gently the view turns to something that was opened, compared with following a hand. */
export const REGARD_EASE = 3.5;
/** Things right at someone's feet would have them stare at the floor. */
const MOST_DOWN = 0.75;

/**
 * Which way to look to have something in clear view. It ends up a little above
 * the middle, because its panel is at the bottom: more so in a tall window,
 * where the panel is as wide as the view. The turn is always the short way round.
 */
export function regard(camera: PerspectiveCamera, spot: Spot, floor: number, x: number, z: number, yaw: number): { yaw: number; pitch: number } {
  const { box, marker, detail } = spot;
  // Railings and windows are looked through, furniture is looked at.
  const [tx, ty, tz] = detail.at ? [marker.x, marker.y, marker.z] : [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2];
  const turn = Math.atan2(x - tx, z - tz) - yaw;
  const lift = MathUtils.degToRad(camera.fov) * (camera.aspect < 1 ? 0.17 : 0.06);
  const pitch = Math.atan2(ty - floor - EYE, Math.max(0.6, Math.hypot(tx - x, tz - z)));
  return { yaw: yaw + Math.atan2(Math.sin(turn), Math.cos(turn)), pitch: Math.max(-MOST_DOWN, pitch - lift) };
}
