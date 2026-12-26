import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type PerspectiveCamera } from 'three';
import { BUILDING as B, floorY, orielSpan } from '@/data/building';
import type { Home } from '@/data/homes';
import { bayLook, turnInBay } from '@/store/bayLook';
import { EYE, LOOK_DOWN, useIndoorLens } from './lens';
import { useDrag } from './useDrag';

/** How far back from the end of the bay someone stands: where it meets the room, with its sides around the view. */
const BACK = 2.7;
/** Seconds the view takes to follow. */
const FOLLOW = 0.12;

/** Someone standing in the bay of a home, looking out. They can turn, but not walk. */
export function BayCamera({ home, still }: { home: Home; still: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const [a, b] = useMemo(() => orielSpan(home), [home]);
  const now = useRef({ yaw: 0, pitch: 0 });
  useIndoorLens(camera);
  useDrag({ onTurn: turnInBay, scrolls: true });

  useEffect(() => {
    Object.assign(bayLook, { yaw: 0, pitch: 0 });
    now.current = { yaw: 0, pitch: 0 };
  }, [home]);

  useFrame((_, delta) => {
    const follow = still ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) / FOLLOW);
    now.current.yaw = MathUtils.lerp(now.current.yaw, bayLook.yaw, follow);
    now.current.pitch = MathUtils.lerp(now.current.pitch, bayLook.pitch, follow);
    camera.position.set((a + b) / 2, floorY(home.floor) + EYE, B.front + B.orielDepth - BACK);
    // Straight ahead is south, which is +Z.
    camera.rotation.set(LOOK_DOWN + now.current.pitch, Math.PI + now.current.yaw, 0, 'YXZ');
  }, -3);
  return null;
}
