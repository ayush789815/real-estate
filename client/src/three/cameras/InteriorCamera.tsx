import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import { MathUtils, type Group, type Object3D, type PerspectiveCamera } from 'three';
import { filesInView } from '@/data/apartments/roomFiles';
import type { Stay } from '@/data/apartments/inside';
import { floorY } from '@/data/building';
import { useInterior } from '@/store/interior';
import { useRooms } from '@/store/rooms';
import { stick, visitor } from '@/store/visitor';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { nearestClear, walk, type Ground } from '@/three/interior/walk/collision';
import { enteredRoom } from '@/three/interior/walk/entered';
import { listenToKeys } from '@/three/interior/walk/keys';
import { pointAt } from '@/three/interior/walk/pointAt';
import { route } from '@/three/interior/walk/route';
import { EYE, useIndoorLens } from './lens';
import { standAt, standOn } from './stand';
import { useDrag } from './useDrag';

const MAX_PITCH = 1.25;
/** Metres per second. */
const WALK = 1.4;
const FAST = 2.2;
/** Radians per second with Q and E. */
const TURN = 1.5;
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
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useIndoorLens(camera);
  const look = useRef({ yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0, ready: false });
  const body = useRef({ vx: 0, vz: 0, route: [] as (readonly [number, number])[], stuck: 0, placed: false });
  const keys = useRef<ReturnType<typeof listenToKeys> | null>(null);
  const marker = useRef<Group>(null);

  // Arriving from elsewhere. Someone who walked into this room, or came here with the tour, is already in it.
  useEffect(() => {
    const { plan, room, home } = stay;
    if (visitor.home !== home.id || visitor.room !== room) {
      const view = viewIn(room);
      Object.assign(visitor, { home: home.id, room, ...(view ? standAt(view) : standOn(plan.views.find((v) => v.room === room)!)) });
      body.current = { vx: 0, vz: 0, route: [], stuck: 0, placed: false };
    } else if (look.current.ready) return;
    const { yaw, pitch } = visitor;
    look.current = { yaw, pitch, yawGoal: yaw, pitchGoal: pitch, ready: true };
  }, [stay, viewIn]);

  useEffect(() => {
    const listening = listenToKeys();
    keys.current = listening;
    return () => {
      listening.stop();
      [stick.x, stick.y] = [0, 0];
    };
  }, []);

  const onTurn = useCallback((yaw: number, pitch: number) => {
    const goal = look.current;
    goal.yawGoal += yaw;
    goal.pitchGoal = MathUtils.clamp(goal.pitchGoal + pitch, -MAX_PITCH, MAX_PITCH);
    if (!useInterior.getState().looked) useInterior.setState({ looked: true });
  }, []);
  const onTap = useCallback(
    (x: number, y: number) => {
      const here = ground();
      const point = pointAt(camera, x, y, solid());
      const way = here && point && route(here, [visitor.x, visitor.z], point);
      if (way) body.current.route = way;
    },
    [camera, ground, solid],
  );
  useDrag({ onTurn, onTap, holds: true });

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

    const next = ready && visitor.room === stay.room ? enteredRoom(stay.plan, visitor.room, visitor.x, visitor.z) : null;
    if (next) {
      visitor.room = next;
      onRoom(next);
    }

    camera.position.set(visitor.x, floorY(stay.home.floor) + EYE, visitor.z);
    camera.rotation.set(l.pitch, l.yaw, 0, 'YXZ');
    [visitor.yaw, visitor.pitch] = [l.yaw, l.pitch];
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
