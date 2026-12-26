import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CatmullRomCurve3, MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { Shot } from '@/data/heroShots';

interface Props {
  shots: readonly Shot[];
  /** 0..1, read every frame. */
  progress: () => number;
  /** Seconds the camera takes to catch up with its target. 0 cuts straight there. */
  ease?: number;
  /** How far the view drifts with the pointer, in metres. */
  drift?: number;
  /** Asked when other shots are handed over: travel to them from here, rather than cut? */
  glides?: () => boolean;
}

/** Seconds in which most of the way between two sets of shots is covered. */
const GLIDE = 0.45;

/** Flies through authored shots along a smooth path, lingering at each one. */
export function ShotCamera({ shots, progress, ease = 0.35, drift = 0, glides }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const eased = useRef<number | null>(null);
  const sway = useRef({ x: 0, y: 0 });
  const scratch = useMemo(() => ({ position: new Vector3(), target: new Vector3(), side: new Vector3() }), []);
  const flown = useRef(shots);
  /** Where the camera was last, before any drift, and how far that still is from where it should be. */
  const last = useMemo(() => ({ position: new Vector3(), target: new Vector3(), fov: 0 }), []);
  const behind = useMemo(() => ({ position: new Vector3(), target: new Vector3(), fov: 0 }), []);

  const path = useMemo(() => {
    const curve = (key: 'position' | 'target') =>
      new CatmullRomCurve3(shots.map((s) => new Vector3(...s[key])), false, 'centripetal');
    return { position: curve('position'), target: curve('target') };
  }, [shots]);

  useFrame(({ pointer }, delta) => {
    const step = Math.min(delta, 0.1);
    const goal = MathUtils.clamp(progress(), 0, 1);
    const handed = flown.current !== shots;
    if (handed) eased.current = null;
    flown.current = shots;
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
    let fov = MathUtils.lerp(shots[i].fov, shots[i + 1].fov, t);
    if (handed) {
      const travel = ease > 0 && glides?.();
      behind.position.subVectors(last.position, position).multiplyScalar(travel ? 1 : 0);
      behind.target.subVectors(last.target, target).multiplyScalar(travel ? 1 : 0);
      behind.fov = travel ? last.fov - fov : 0;
    }
    const remains = Math.exp(-step / GLIDE);
    position.add(behind.position.multiplyScalar(remains));
    target.add(behind.target.multiplyScalar(remains));
    fov += behind.fov *= remains;
    last.position.copy(position);
    last.target.copy(target);
    last.fov = fov;
    if (drift > 0) {
      sway.current.x = MathUtils.damp(sway.current.x, pointer.x, 2, step);
      sway.current.y = MathUtils.damp(sway.current.y, pointer.y, 2, step);
      side.subVectors(target, position).cross(camera.up).normalize();
      position.addScaledVector(side, sway.current.x * drift);
      position.y += sway.current.y * drift * 0.4;
    }
    camera.position.copy(position);
    camera.lookAt(target);
    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }, -3);

  return null;
}
