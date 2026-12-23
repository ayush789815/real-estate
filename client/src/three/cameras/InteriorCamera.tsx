import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import { MathUtils, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three';
import { filesInView } from '@/data/apartments/roomFiles';
import type { Stay } from '@/data/apartments/inside';
import { floorY } from '@/data/building';
import { openDetail, useDetails } from '@/store/details';
import { useInterior } from '@/store/interior';
import { useRooms } from '@/store/rooms';
import { stick, visitor } from '@/store/visitor';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { pickAt } from '@/three/interior/hotspots/Hotspots';
import type { SpotField } from '@/three/interior/hotspots/SpotField';
import { nearestClear, walk, type Ground } from '@/three/interior/walk/collision';
import { enteredRoom } from '@/three/interior/walk/entered';
import { listenToKeys } from '@/three/interior/walk/keys';
import { pointAt } from '@/three/interior/walk/pointAt';
import { route } from '@/three/interior/walk/route';
import { EYE, useIndoorLens } from './lens';
import { REGARD_EASE, regard } from './regard';
import { standAt, standOn } from './stand';
import { useDrag } from './useDrag';

const MAX_PITCH = 1.25;
/** Metres per second. */
const WALK = 1.4;
const FAST = 2.2;
/** Radians per second with Q and E. */
const TURN = 1.5;
/** Metres to step closer to something that was opened, and how close is close enough. */
const STEP = 0.5;
const CLOSE = 1.3;
/** Something opened from the list can be across the room. This near is near enough to see it. */
const ACROSS = 2.6;

type Way = (readonly [number, number])[];

interface Props {
  stay: Stay;
  still: boolean;
  /** The viewpoint an artist placed in the model. Without one, the plan's is used. */
  viewIn: (room: string) => Object3D | undefined;
  /** Where people may walk. Null until the model with the limits is there. */
  ground: () => Ground | null;
  /** What can be pointed at to walk there. */
  solid: () => readonly Object3D[];
  /** What can be opened. */
  field: SpotField;
  /** Someone walked into another room. */
  onRoom: (room: string) => void;
}

/** A visitor: stands at a room's viewpoint, looks around, and walks where there is room to. */
export function InteriorCamera({ stay, still, viewIn, ground, solid, field, onRoom }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useIndoorLens(camera);
  const look = useRef({ yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0, ready: false });
  const body = useRef({ vx: 0, vz: 0, route: [] as Way, stuck: 0, placed: false });
  const keys = useRef<ReturnType<typeof listenToKeys> | null>(null);
  const marker = useRef<Group>(null);
  const height = useThree((s) => s.size.height);
  /** The thing being looked at, until someone looks or walks elsewhere. */
  const regarded = useRef<string | null>(null);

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
    regarded.current = null;
    goal.yawGoal += yaw;
    goal.pitchGoal = MathUtils.clamp(goal.pitchGoal + pitch, -MAX_PITCH, MAX_PITCH);
    if (!useInterior.getState().looked) useInterior.setState({ looked: true });
  }, []);
  const onTap = useCallback(
    (x: number, y: number) => {
      const spot = pickAt(field, camera, height, x, y);
      if (spot) return openDetail(spot.detail.id);
      regarded.current = null;
      const here = ground();
      const point = pointAt(camera, x, y, solid());
      const way = here && point && route(here, [visitor.x, visitor.z], point);
      if (way) body.current.route = way;
    },
    [camera, height, field, ground, solid],
  );
  useDrag({ onTurn, onTap, holds: true });

  useEffect(
    () =>
      useInterior.subscribe(({ turn }, before) => {
        if (!turn || turn === before.turn) return;
        regarded.current = null;
        look.current.yawGoal += turn.by;
      }),
    [],
  );

  // Turn to whatever is opened, and step a little closer.
  useEffect(
    () =>
      useDetails.subscribe(({ open }, before) => {
        if (open === before.open) return;
        const spot = field.get(open);
        regarded.current = spot ? open : null;
        const here = ground();
        if (!spot || !here) return;
        const { x, z } = visitor;
        const foot = [MathUtils.clamp(x, spot.box.min.x, spot.box.max.x), MathUtils.clamp(z, spot.box.min.z, spot.box.max.z)] as const;
        const far = Math.hypot(foot[0] - x, foot[1] - z);
        const eye = new Vector3(x, floorY(stay.home.floor) + EYE, z);
        const inSight = (atX: number, atZ: number) => field.sees(eye.setX(atX).setZ(atZ), spot);
        if (far > ACROSS + STEP || !inSight(x, z)) {
          // Round a corner if need be: near isn't enough when there is a wall between.
          const near = (atX: number, atZ: number) => Math.hypot(foot[0] - atX, foot[1] - atZ) <= ACROSS && inSight(atX, atZ);
          body.current.route = until(route(here, [x, z], foot) ?? [], [x, z], near);
        } else if (far > CLOSE && !still) {
          const step = Math.min(STEP, far - CLOSE) / far;
          body.current.route = [walk(here, x, z, (foot[0] - x) * step, (foot[1] - z) * step)];
        }
      }),
    [field, ground, still, stay.home.floor],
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
      regarded.current = null;
      l.yawGoal += asked.turn * TURN * delta;
      if (!looked) useInterior.setState({ looked: true });
    }
    const spot = field.get(regarded.current);
    if (spot) {
      const to = regard(camera, spot, floorY(stay.home.floor), visitor.x, visitor.z, l.yaw);
      [l.yawGoal, l.pitchGoal] = [to.yaw, to.pitch];
    }
    const ease = still ? 1000 : spot ? REGARD_EASE : held ? 45 : 14;
    l.yaw = MathUtils.damp(l.yaw, l.yawGoal, ease, delta);
    l.pitch = MathUtils.damp(l.pitch, l.pitchGoal, ease, delta);

    // Which way, and how fast.
    const right = asked.right + stick.x;
    const forward = asked.forward + stick.y;
    let [goalX, goalZ] = [0, 0];
    if (ready && (right || forward)) {
      b.route = [];
      regarded.current = null;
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

/** A way that ends at the first point along it that will do, or at its end. */
function until(way: Way, from: readonly [number, number], enough: (x: number, z: number) => boolean): Way {
  let [ax, az] = from;
  for (const [i, [bx, bz]] of way.entries()) {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1));
    for (let k = 1; k <= steps; k++) {
      const [x, z] = [ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps];
      if (enough(x, z)) return [...way.slice(0, i), [x, z]];
    }
    [ax, az] = [bx, bz];
  }
  return way;
}
