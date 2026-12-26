import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { MathUtils, type PerspectiveCamera } from 'three';
import { useInterior } from '@/store/interior';

/** Radians per pixel while the pointer is held. */
const HELD = 0.0022;
/** A press that moves less than this, for less than this long, points at something. */
const TAP = { pixels: 7, ms: 450 };

interface Use {
  /** Turn the view by this much, in radians. */
  onTurn: (yaw: number, pitch: number) => void;
  /** Someone pointed at something: x and y run from 0 to 1 across the view. While the pointer is held, the middle. */
  onTap?: (x: number, y: number) => void;
  onPress?: () => void;
  /** Offer to hold the pointer, so the mouse looks around without dragging. */
  holds?: boolean;
  /** Leaves up and down to the page, for a view that is only part of one. */
  scrolls?: boolean;
}

/** Looking around with a finger or the mouse. The callbacks have to stay the same from one drawing to the next. */
export function useDrag({ onTurn, onTap, onPress, holds = false, scrolls = false }: Use): void {
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useEffect(() => {
    let finger: { id: number; x: number; y: number; startX: number; startY: number; since: number } | null = null;
    const isHeld = () => document.pointerLockElement === canvas;
    const down = (event: PointerEvent) => {
      if (isHeld() && event.button === 0) onTap?.(0.5, 0.5);
      if (finger || event.button !== 0 || isHeld()) return;
      finger = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, since: event.timeStamp };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
      onPress?.();
    };
    const move = (event: PointerEvent) => {
      // Browsers sometimes report one huge jump as they take hold of the pointer.
      if (isHeld()) return Math.hypot(event.movementX, event.movementY) < 400 ? onTurn(-event.movementX * HELD, -event.movementY * HELD) : undefined;
      if (event.pointerId !== finger?.id) return;
      // A hand that trembles while pointing isn't dragging yet.
      if (event.timeStamp - finger.since < TAP.ms && Math.hypot(event.clientX - finger.startX, event.clientY - finger.startY) < TAP.pixels) return;
      // The point under the pointer stays under it, whatever the size of the window.
      const perPixel = MathUtils.degToRad(camera.fov) / canvas.clientHeight;
      onTurn((event.clientX - finger.x) * perPixel, (event.clientY - finger.y) * perPixel);
      Object.assign(finger, { x: event.clientX, y: event.clientY });
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== finger?.id) return;
      const { x, startX, y, startY, since } = finger;
      finger = null;
      canvas.style.cursor = 'grab';
      if (event.type !== 'pointerup' || x !== startX || y !== startY || event.timeStamp - since >= TAP.ms) return;
      const area = canvas.getBoundingClientRect();
      onTap?.((event.clientX - area.left) / area.width, (event.clientY - area.top) / area.height);
    };
    const lockChanged = () => {
      finger = null;
      useInterior.setState({ held: isHeld() });
    };
    const { touchAction } = canvas.style;
    canvas.style.touchAction = scrolls ? 'pan-y' : 'none';
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    document.addEventListener('pointerlockchange', lockChanged);
    if (holds) useInterior.setState({ hold: async () => canvas.requestPointerLock() });
    return () => {
      canvas.style.touchAction = touchAction;
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      document.removeEventListener('pointerlockchange', lockChanged);
      if (isHeld()) document.exitPointerLock();
      useInterior.setState({ held: false, hold: null });
    };
  }, [canvas, camera, onTurn, onTap, onPress, holds, scrolls]);
}
