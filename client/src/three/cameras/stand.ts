import { Euler, Quaternion, Vector3, type Object3D } from 'three';
import type { Pose } from '@/three/interior/tour/leg';
import { LOOK_DOWN } from './lens';

/** Where an artist's viewpoint in the model puts someone. */
export function standAt(view: Object3D): Pose {
  view.updateWorldMatrix(true, false);
  const at = view.getWorldPosition(new Vector3());
  const turn = new Euler().setFromQuaternion(view.getWorldQuaternion(new Quaternion()), 'YXZ');
  return { x: at.x, z: at.z, yaw: turn.y, pitch: turn.x + LOOK_DOWN };
}

/** The same for a viewpoint in our own data. */
export const standOn = ({ from, to }: { from: readonly [number, number]; to: readonly [number, number] }): Pose => ({
  x: from[0],
  z: from[1],
  yaw: Math.atan2(from[0] - to[0], from[1] - to[1]),
  pitch: LOOK_DOWN,
});
