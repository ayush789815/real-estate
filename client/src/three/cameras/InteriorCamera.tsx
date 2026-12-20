import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, MathUtils, Quaternion, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three';
import { filesInView } from '@/data/apartments/roomFiles';
import type { Stay } from '@/data/apartments/inside';
import { floorY } from '@/data/building';
import { useInterior } from '@/store/interior';
import { useRooms } from '@/store/rooms';
import { stick, visitor } from '@/store/visitor';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { nearestClear, walk, type Ground } from '@/three/interior/walk/collision';
import { listenToKeys } from '@/three/interior/walk/keys';
import { pointAt } from '@/three/interior/walk/pointAt';
import { route } from '@/three/interior/walk/route';

const EYE = 1.6;
/** Close enough never to cut into a wall someone stands beside. */
const NEAR = 0.1;
const MAX_PITCH = 1.25;
/** Metres per second. */
const WALK = 1.4;
const FAST = 2.2;
/** Radians per second with Q and E. */
const TURN = 1.5;
/** Radians per pixel while the pointer is held. */
const HELD = 0.0022;
/** A press that moves less than this, for less than this long, points at something. */
const TAP = { pixels: 7, ms: 450 };
/** How far into the next room someone has to be. Stops the name flickering on the line between two. */
const CROSSED = 0.2;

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
  /** Where people may walk. Null until the model with the limits is there. */
  ground: () => Ground | null;
  /** What can be pointed at to walk there. */
  solid: () => readonly Object3D[];
  /** Someone walked into another room. */
  onRoom: (room: string) => void;
}

/** A visitor: stands at a room's viewpoint, looks around, and walks where there is room to. */
export function InteriorCamera({ stay, still, viewIn, ground, solid, onRoom }: Props) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const look = useRef({ yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0 });
  const body = useRef({ vx: 0, vz: 0, route: [] as (readonly [number, number])[], stuck: 0, home: '', room: '', placed: false });
  const keys = useRef<ReturnType<typeof listenToKeys> | null>(null);
  const marker = useRef<Group>(null);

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

  // Arriving from elsewhere. Someone who walked into this room is already in it.
  useEffect(() => {
    const { plan, room, home } = stay;
    const b = body.current;
    if (b.home === home.id && b.room === room) return;
    const view = viewIn(room);
    let yaw: number;
    let pitch = -0.06;
    if (view) {
      const at = new Vector3();
      view.updateWorldMatrix(true, false);
      view.getWorldPosition(at);
      const turn = new Euler().setFromQuaternion(view.getWorldQuaternion(new Quaternion()), 'YXZ');
      [yaw, pitch] = [turn.y, turn.x + pitch];
      [visitor.x, visitor.z] = [at.x, at.z];
    } else {
      const { from, to } = plan.views.find((v) => v.room === room)!;
      [visitor.x, visitor.z] = from;
      yaw = Math.atan2(from[0] - to[0], from[1] - to[1]);
    }
    look.current = { yaw, pitch, yawGoal: yaw, pitchGoal: pitch };
    body.current = { vx: 0, vz: 0, route: [], stuck: 0, home: home.id, room, placed: false };
  }, [stay, viewIn]);

  useEffect(() => {
    const listening = listenToKeys();
    keys.current = listening;
    return () => {
      listening.stop();
      [stick.x, stick.y] = [0, 0];
    };
  }, []);

  useEffect(() => {
    const canvas = gl.domElement;
    let finger: { id: number; x: number; y: number; startX: number; startY: number; since: number } | null = null;
    const turnBy = (x: number, y: number) => {
      const goal = look.current;
      goal.yawGoal += x;
      goal.pitchGoal = MathUtils.clamp(goal.pitchGoal + y, -MAX_PITCH, MAX_PITCH);
      if (!useInterior.getState().looked) useInterior.setState({ looked: true });
    };
    const isHeld = () => document.pointerLockElement === canvas;
    const down = (event: PointerEvent) => {
      if (finger || event.button !== 0 || isHeld()) return;
      finger = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, since: event.timeStamp };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const move = (event: PointerEvent) => {
      // Browsers sometimes report one huge jump as they take hold of the pointer.
      if (isHeld()) return Math.hypot(event.movementX, event.movementY) < 400 ? turnBy(-event.movementX * HELD, -event.movementY * HELD) : undefined;
      if (event.pointerId !== finger?.id) return;
      // A hand that trembles while pointing isn't dragging yet.
      if (event.timeStamp - finger.since < TAP.ms && Math.hypot(event.clientX - finger.startX, event.clientY - finger.startY) < TAP.pixels) return;
      // The point under the pointer stays under it, whatever the size of the window.
      const perPixel = MathUtils.degToRad(camera.fov) / canvas.clientHeight;
      turnBy((event.clientX - finger.x) * perPixel, (event.clientY - finger.y) * perPixel);
      Object.assign(finger, { x: event.clientX, y: event.clientY });
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== finger?.id) return;
      const { x, startX, y, startY, since } = finger;
      finger = null;
      canvas.style.cursor = 'grab';
      if (event.type === 'pointerup' && x === startX && y === startY && event.timeStamp - since < TAP.ms) goTo(event);
    };
    const goTo = (event: PointerEvent) => {
      const area = canvas.getBoundingClientRect();
      const here = ground();
      const point = pointAt(
        camera,
        (event.clientX - area.left) / area.width,
        (event.clientY - area.top) / area.height,
        solid(),
      );
      const way = here && point && route(here, [visitor.x, visitor.z], point);
      if (way) body.current.route = way;
    };
    const lockChanged = () => {
      finger = null;
      useInterior.setState({ held: isHeld() });
    };
    const { touchAction } = canvas.style;
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    document.addEventListener('pointerlockchange', lockChanged);
    useInterior.setState({ hold: async () => canvas.requestPointerLock() });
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
  }, [gl, camera, ground, solid]);

  useEffect(
    () =>
      useInterior.subscribe(({ turn }, before) => {
        if (turn && turn !== before.turn) look.current.yawGoal += turn.by;
      }),
    [],
  );

  useFrame((_, frame) => {
    const delta = Math.min(frame, 0.1);
    const l = look.current;
    const b = body.current;
    const { covered, held, looked, walked } = useInterior.getState();
    const { states } = useRooms.getState();
    const limits = ground();
    const ready = !covered && limits !== null && filesInView(stay.plan, stay.room).every((f) => states[f]?.status === 'ready');

    // An artist's viewpoint may stand closer to something than a person can.
    if (limits && !b.placed) {
      [visitor.x, visitor.z] = nearestClear(limits, visitor.x, visitor.z);
      b.placed = true;
    }

    const asked = keys.current?.read() ?? { right: 0, forward: 0, turn: 0, fast: false };
    if (ready && asked.turn) {
      l.yawGoal += asked.turn * TURN * delta;
      if (!looked) useInterior.setState({ looked: true });
    }
    const ease = still ? 1000 : held ? 45 : 14;
    l.yaw = MathUtils.damp(l.yaw, l.yawGoal, ease, delta);
    l.pitch = MathUtils.damp(l.pitch, l.pitchGoal, ease, delta);

    // Which way, and how fast.
    const right = asked.right + stick.x;
    const forward = asked.forward + stick.y;
    let [goalX, goalZ] = [0, 0];
    if (ready && (right || forward)) {
      b.route = [];
      const speed = (asked.fast ? FAST : WALK) / Math.max(1, Math.hypot(right, forward));
      goalX = (Math.cos(l.yaw) * right - Math.sin(l.yaw) * forward) * speed;
      goalZ = (-Math.sin(l.yaw) * right - Math.cos(l.yaw) * forward) * speed;
    } else if (ready && b.route.length) {
      const [nextX, nextZ] = b.route[0];
      const distance = Math.hypot(nextX - visitor.x, nextZ - visitor.z);
      const last = b.route.length === 1;
      if (still) {
        // Straight there, for people who prefer less motion.
        [visitor.x, visitor.z] = b.route.at(-1)!;
        b.route = [];
      } else if (distance < (last ? 0.03 : 0.12)) b.route.shift();
      else {
        const speed = last ? Math.min(WALK, 0.15 + distance * 4) : WALK;
        goalX = ((nextX - visitor.x) / distance) * speed;
        goalZ = ((nextZ - visitor.z) / distance) * speed;
      }
    } else if (!ready) b.route = [];

    const gain = still ? 1000 : 18;
    b.vx = MathUtils.damp(b.vx, goalX, gain, delta);
    b.vz = MathUtils.damp(b.vz, goalZ, gain, delta);
    if (limits && ready && Math.hypot(b.vx, b.vz) > 0.005) {
      const [x, z] = walk(limits, visitor.x, visitor.z, b.vx * delta, b.vz * delta);
      const moved = Math.hypot(x - visitor.x, z - visitor.z);
      [visitor.x, visitor.z] = [x, z];
      // Something is in the way after all.
      b.stuck = moved < 0.1 * delta ? b.stuck + delta : 0;
      if (b.stuck > 0.5) b.route = [];
      if (!walked && moved > 0) useInterior.setState({ walked: true });
    }

    if (ready && b.room === stay.room) {
      const inRoom = (id: string, inset: number) =>
        stay.plan.rooms
          .find((r) => r.id === id)!
          .area.some((a) => visitor.x > a[0] + inset && visitor.x < a[2] - inset && visitor.z > a[1] + inset && visitor.z < a[3] - inset);
      if (!inRoom(b.room, -0.01)) {
        const next = stay.plan.rooms.find((r) => inRoom(r.id, CROSSED));
        if (next) {
          b.room = next.id;
          onRoom(next.id);
        }
      }
    }

    camera.position.set(visitor.x, floorY(stay.home.floor) + EYE, visitor.z);
    camera.rotation.set(l.pitch, l.yaw, 0, 'YXZ');
    visitor.yaw = l.yaw;
    const target = b.route.at(-1);
    if (marker.current) {
      marker.current.visible = target !== undefined;
      if (target) marker.current.position.set(target[0], floorY(stay.home.floor) + 0.012, target[1]);
    }
  }, -3);

  // A light ring in a dark one shows on pale stone and on dark timber.
  return (
    <group ref={marker} rotation-x={-Math.PI / 2} visible={false}>
      <mesh layers={UNREFLECTED_LAYER}>
        <ringGeometry args={[0.12, 0.165, 40]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh layers={UNREFLECTED_LAYER}>
        <ringGeometry args={[0.165, 0.185, 40]} />
        <meshBasicMaterial color="#1c2f38" />
      </mesh>
    </group>
  );
}
