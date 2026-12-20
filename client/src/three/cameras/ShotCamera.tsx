import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CatmullRomCurve3, MathUtils, Vector3, type PerspectiveCamera } from 'three';

export interface Shot {
  /** Progress at which the camera arrives. */
  at: number;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

interface Props {
  shots: readonly Shot[];
  /** 0..1, read every frame. */
  progress: () => number;
  /** Seconds the camera takes to catch up with its target. 0 cuts straight there. */
  ease?: number;
  /** How far the view drifts with the pointer, in metres. */
  drift?: number;
}

/** Flies through authored shots along a smooth path, lingering at each one. */
export function ShotCamera({ shots, progress, ease = 0.35, drift = 0 }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const eased = useRef<number | null>(null);
  const sway = useRef({ x: 0, y: 0 });
  const scratch = useMemo(() => ({ position: new Vector3(), target: new Vector3(), side: new Vector3() }), []);

  const path = useMemo(() => {
    const curve = (key: 'position' | 'target') =>
      new CatmullRomCurve3(shots.map((s) => new Vector3(...s[key])), false, 'centripetal');
    return { position: curve('position'), target: curve('target') };
  }, [shots]);

  useFrame(({ pointer }, delta) => {
    const step = Math.min(delta, 0.1);
    const goal = MathUtils.clamp(progress(), 0, 1);
    eased.current =
      eased.current === null || ease === 0 ? goal : MathUtils.damp(eased.current, goal, 1 / ease, step);

    const p = eased.current;
    let i = 0;
    while (i < shots.length - 2 && p > shots[i + 1].at) i++;
    const local = MathUtils.clamp((p - shots[i].at) / (shots[i + 1].at - shots[i].at), 0, 1);
    const t = MathUtils.lerp(local, MathUtils.smootherstep(local, 0, 1), 0.75);
    const along = (i + t) / (shots.length - 1);

    const { position, target, side } = scratch;
    path.position.getPoint(along, position);
    path.target.getPoint(along, target);
    if (drift > 0) {
      sway.current.x = MathUtils.damp(sway.current.x, pointer.x, 2, step);
      sway.current.y = MathUtils.damp(sway.current.y, pointer.y, 2, step);
      side.subVectors(target, position).cross(camera.up).normalize();
      position.addScaledVector(side, sway.current.x * drift);
      position.y += sway.current.y * drift * 0.4;
    }
    camera.position.copy(position);
    camera.lookAt(target);
    const fov = MathUtils.lerp(shots[i].fov, shots[i + 1].fov, t);
    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }, -3);

  return null;
}
