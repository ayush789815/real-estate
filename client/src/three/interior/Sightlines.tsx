import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, MathUtils, type Object3D, type PerspectiveCamera } from 'three';
import type { ApartmentPlan } from '@/data/apartments/plan';
import { roomsIn, type RoomFileId } from '@/data/apartments/roomFiles';
import { halfWidth, sightFrom } from '@/data/apartments/sight';
import { UNSEEN_LAYER } from '@/three/core/layers';
import type { LoadedRoom } from './rooms/loadRoom';

/** Objects moved out of sight, with the layers each part was on. */
const hidden = new WeakMap<Object3D, Map<Object3D, number>>();

function show(root: Object3D, seen: boolean): void {
  const before = hidden.get(root);
  if (seen === !before) return;
  if (before) {
    for (const [object, mask] of before) object.layers.mask = mask;
    hidden.delete(root);
    return;
  }
  const masks = new Map<Object3D, number>();
  root.traverse((object) => {
    masks.set(object, object.layers.mask);
    object.layers.set(UNSEEN_LAYER);
  });
  hidden.set(root, masks);
}

interface Props {
  plan: ApartmentPlan;
  rooms: ReadonlyMap<RoomFileId, LoadedRoom>;
  /** Show everything: a mirror can look anywhere. */
  all: boolean;
}

/**
 * Leaves out what no doorway or window shows from here: rooms round the corner,
 * and in rooms without a view the harbour, the building and the sky. Draws nothing itself.
 */
export function Sightlines({ plan, rooms, all }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const turned = useRef(new Euler(0, 0, 0, 'YXZ'));

  useFrame(() => {
    const { x: pitch, y: yaw } = turned.current.setFromQuaternion(camera.quaternion);
    const half = halfWidth(MathUtils.degToRad(camera.fov), camera.aspect, pitch);
    const sight = all ? null : sightFrom(plan, camera.position.x, camera.position.z, yaw, half);
    for (const [file, { scene: room }] of rooms) {
      const inside = roomsIn(file);
      // Doors and frames belong to every room.
      show(room, sight === null || inside.length === 0 || inside.some((r) => sight.rooms.has(r)));
    }
    for (const object of scene.children) if (object.userData.outdoors) show(object, sight === null || sight.outside);
    // After the camera has moved, before anything is drawn.
  }, -2.5);

  useEffect(
    () => () => {
      for (const object of scene.children) if (object.userData.outdoors) show(object, true);
    },
    [scene],
  );
  return null;
}
