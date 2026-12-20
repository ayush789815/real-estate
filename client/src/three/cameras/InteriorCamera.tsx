import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, MathUtils, Quaternion, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { Stay } from '@/data/apartments/inside';
import { floorY } from '@/data/building';
import { useInterior } from '@/store/interior';

const EYE = 1.6;
/** Close enough never to cut into a wall someone stands beside. */
const NEAR = 0.1;
const MAX_PITCH = 1.25;

/** A natural view in a wide window, and a room's width in a tall one. */
export function insideFov(aspect: number): number {
  const wide = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(24)) / aspect));
  return MathUtils.clamp(wide, 56, 78);
}

interface Props {
  stay: Stay;
  still: boolean;
  /** The viewpoint an artist placed in the model. Without one, the plan's is used. */
  viewIn: (room: string) => Object3D | undefined;
}

/** Stands at a room's viewpoint and looks around by dragging. Walking comes with milestone D. */
export function InteriorCamera({ stay, still, viewIn }: Props) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const look = useRef({ yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0 });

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

  useEffect(() => {
    const { plan, room, home } = stay;
    const view = viewIn(room);
    let yaw: number;
    let pitch = -0.06;
    if (view) {
      view.updateWorldMatrix(true, false);
      view.getWorldPosition(camera.position);
      const turn = new Euler().setFromQuaternion(view.getWorldQuaternion(new Quaternion()), 'YXZ');
      [yaw, pitch] = [turn.y, turn.x + pitch];
    } else {
      const { from, to } = plan.views.find((v) => v.room === room)!;
      camera.position.copy(new Vector3(from[0], floorY(home.floor) + EYE, from[1]));
      yaw = Math.atan2(from[0] - to[0], from[1] - to[1]);
    }
    look.current = { yaw, pitch, yawGoal: yaw, pitchGoal: pitch };
  }, [camera, stay, viewIn]);

  useEffect(() => {
    const canvas = gl.domElement;
    let finger: { id: number; x: number; y: number } | null = null;
    const down = (event: PointerEvent) => {
      if (finger || event.button !== 0) return;
      finger = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== finger?.id) return;
      // The point under the pointer stays under it, whatever the size of the window.
      const perPixel = MathUtils.degToRad(camera.fov) / canvas.clientHeight;
      const goal = look.current;
      goal.yawGoal += (event.clientX - finger.x) * perPixel;
      goal.pitchGoal = MathUtils.clamp(goal.pitchGoal + (event.clientY - finger.y) * perPixel, -MAX_PITCH, MAX_PITCH);
      finger = { id: finger.id, x: event.clientX, y: event.clientY };
      if (!useInterior.getState().looked) useInterior.setState({ looked: true });
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== finger?.id) return;
      finger = null;
      canvas.style.cursor = 'grab';
    };
    const { touchAction } = canvas.style;
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    return () => {
      canvas.style.touchAction = touchAction;
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
    };
  }, [gl, camera]);

  useEffect(
    () =>
      useInterior.subscribe(({ turn }, before) => {
        if (turn && turn !== before.turn) look.current.yawGoal += turn.by;
      }),
    [],
  );

  useFrame((_, delta) => {
    const l = look.current;
    const speed = still ? 1000 : 14;
    l.yaw = MathUtils.damp(l.yaw, l.yawGoal, speed, Math.min(delta, 0.1));
    l.pitch = MathUtils.damp(l.pitch, l.pitchGoal, speed, Math.min(delta, 0.1));
    camera.rotation.set(l.pitch, l.yaw, 0, 'YXZ');
  }, -3);
  return null;
}
