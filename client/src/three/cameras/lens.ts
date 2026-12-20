import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { MathUtils, type PerspectiveCamera } from 'three';

/** Eye height in metres. */
export const EYE = 1.6;
/** How far down someone looks on arriving. */
export const LOOK_DOWN = -0.06;
/** Close enough never to cut into a wall someone stands beside. */
const NEAR = 0.1;

/** A natural view in a wide window, and a room's width in a tall one. */
export function insideFov(aspect: number): number {
  const wide = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(24)) / aspect));
  return MathUtils.clamp(wide, 56, 78);
}

/** Sets the camera up for standing in a room, and puts it back afterwards. */
export function useIndoorLens(camera: PerspectiveCamera): void {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  useEffect(() => {
    const { near } = camera;
    camera.near = NEAR;
    camera.updateProjectionMatrix();
    return () => {
      camera.near = near;
      camera.updateProjectionMatrix();
    };
  }, [camera]);

  useEffect(() => {
    camera.fov = insideFov(aspect);
    camera.updateProjectionMatrix();
  }, [camera, aspect]);
}
