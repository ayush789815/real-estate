import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import { MathUtils, type Object3D, type PerspectiveCamera } from 'three';
import type { Stay } from '@/data/apartments/inside';
import { filesInView } from '@/data/apartments/roomFiles';
import { around, secondsAt, stopIn } from '@/data/apartments/tour';
import { floorY } from '@/data/building';
import { closeDetail, openDetail, useDetails } from '@/store/details';
import { useInterior } from '@/store/interior';
import { useRooms } from '@/store/rooms';
import { pauseTour, useTour } from '@/store/tour';
import { visitor } from '@/store/visitor';
import { pickAt } from '@/three/interior/hotspots/Hotspots';
import type { SpotField } from '@/three/interior/hotspots/SpotField';
import { makeLeg, pace, poseAt, type Leg, type Pose } from '@/three/interior/tour/leg';
import { isClear, nearestClear, type Ground } from '@/three/interior/walk/collision';
import { enteredRoom, roomAt } from '@/three/interior/walk/entered';
import { EYE, useIndoorLens } from './lens';
import { REGARD_EASE, regard } from './regard';
import { standAt, standOn } from './stand';
import { useDrag } from './useDrag';

const MAX_PITCH = 1.1;
/** Metres the camera moves forward while it waits at a stop, if there is room. */
const DRIFT = 0.3;
/** A room has to be loaded this many seconds before the camera gets there. */
const LOOK_OUT = 1.6;

interface Props {
  /** The room the camera is in right now. */
  stay: Stay;
  /** The room of the stop in the address: where the camera is, or where it last was. */
  stop: string;
  still: boolean;
  /** The viewpoint an artist placed for the tour. Without one, our own is used. */
  viewIn: (room: string) => Object3D | undefined;
  ground: () => Ground | null;
  /** What can be opened. */
  field: SpotField;
  /** The camera came into another room. */
  onRoom: (room: string) => void;
  /** The tour is at another stop, or wants to be cut to it when the camera isn't there yet. */
  onStop: (room: string) => void;
}

/** Takes visitors from stop to stop. Rides on a path worked out from where the camera is, so it can be joined anywhere. */
export function TourCamera({ stay, stop, still, viewIn, ground, field, onRoom, onStop }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useIndoorLens(camera);
  const ride = useRef({
    /** Where the camera would be without anyone looking around. */
    pose: { x: 0, z: 0, yaw: 0, pitch: 0 } as Pose,
    leg: null as (Leg & { to: string }) | null,
    at: 0,
    speed: 0,
    /** The stop the camera stands at, if it does. */
    arrived: null as string | null,
    waited: 0,
    drift: 0,
    /** A cut to another stop has been asked for. */
    cutting: false,
  });
  const aside = useRef({ yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0 });
  const height = useThree((s) => s.size.height);
  /** The thing being looked at, until someone looks elsewhere or the tour goes on. */
  const regarded = useRef<string | null>(null);

  const poseIn = useCallback(
    (room: string): Pose => {
      const view = viewIn(room);
      const stop = stopIn(stay.plan, room)!;
      const pose = view ? standAt(view) : standOn(stop);
      if (!view && stop.down) pose.pitch = -MathUtils.degToRad(stop.down);
      const limits = ground();
      if (limits) [pose.x, pose.z] = nearestClear(limits, pose.x, pose.z);
      return pose;
    },
    [stay.plan, viewIn, ground],
  );

  // Arriving from elsewhere. Someone already in this room glides to the stop from where they stand.
  useEffect(() => {
    const { home, room } = stay;
    const r = ride.current;
    if (visitor.home !== home.id || visitor.room !== room) {
      Object.assign(r, { pose: poseIn(room), leg: null, speed: 0, arrived: room, waited: 0, drift: 0 });
      Object.assign(visitor, { home: home.id, room });
      aside.current = { yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0 };
      useTour.setState({ stepping: false, waiting: false });
    } else if (r.arrived === null && !r.leg) {
      r.pose = { x: visitor.x, z: visitor.z, yaw: visitor.yaw, pitch: visitor.pitch };
    }
  }, [stay, poseIn]);

  useEffect(() => {
    ride.current.cutting = false;
    useTour.setState({ to: null, finished: false });
  }, [stop]);

  const onTurn = useCallback((yaw: number, pitch: number) => {
    const goal = aside.current;
    regarded.current = null;
    goal.yawGoal += yaw;
    goal.pitchGoal = MathUtils.clamp(goal.pitchGoal + pitch, -MAX_PITCH, MAX_PITCH);
  }, []);
  const onTap = useCallback(
    (x: number, y: number) => {
      const spot = pickAt(field, camera, height, x, y);
      if (spot) openDetail(spot.detail.id);
    },
    [field, camera, height],
  );
  useDrag({ onTurn, onTap, onPress: pauseTour });

  useEffect(
    () =>
      useDetails.subscribe(({ open }, before) => {
        if (open === before.open) return;
        regarded.current = open;
        if (open) pauseTour();
      }),
    [],
  );
  // One or the other: going on puts away what was open.
  useEffect(() => useTour.subscribe((s, before) => void (s.playing && !before.playing && closeDetail())), []);

  useFrame((_, frame) => {
    const delta = Math.min(frame, 0.1);
    const r = ride.current;
    const look = aside.current;
    const { covered } = useInterior.getState();
    const { playing, stepping, to, waiting } = useTour.getState();
    const limits = ground();
    const { plan } = stay;
    const moving = playing || stepping;
    const target = to ?? stop;

    if (moving) regarded.current = null;
    if (limits && !covered && !r.cutting) {
      // Going on after someone looked around: from what they see now, not from where the tour was looking.
      if (moving && (Math.abs(look.yawGoal) > 0.01 || Math.abs(look.pitchGoal) > 0.01)) {
        r.pose = { ...r.pose, yaw: r.pose.yaw + look.yaw, pitch: r.pose.pitch + look.pitch };
        aside.current = { yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0 };
        Object.assign(r, { leg: null, speed: 0, arrived: null });
      }

      if (r.arrived !== target) {
        if (still) {
          r.pose = poseIn(target);
          arrive(target);
        } else if (r.leg && r.leg.to !== target) {
          // Another stop was asked for on the way. Slow down before turning round.
          advance(limits, false, delta);
          if (r.speed === 0) r.leg = null;
        } else if (!r.leg) {
          const leg = moving ? makeLeg(limits, r.pose, poseIn(target)) : null;
          if (leg) Object.assign(r, { leg: { ...leg, to: target }, at: 0, speed: 0, arrived: null });
          else if (moving && target !== stop) {
            // Something in a new model blocks the way.
            r.cutting = true;
            onStop(target);
          } else if (moving) {
            r.pose = poseIn(target);
            arrive(target);
          }
        } else {
          const ahead = poseAt(r.leg, r.at + LOOK_OUT);
          const files = filesInView(plan, roomAt(plan, ahead.x, ahead.z) ?? visitor.room).map((f) => useRooms.getState().states[f]?.status);
          const held = files.some((s) => s !== 'ready');
          if (held !== waiting) useTour.setState({ waiting: held });
          // The cut covers the view, and the cover says what is missing and offers to try again.
          if (files.includes('failed') && target !== stop) {
            r.cutting = true;
            onStop(target);
          }
          advance(limits, moving && !held, delta);
          if (r.leg && r.at >= r.leg.seconds - 1e-3) arrive(target);
        }
      } else if (playing && !still && target === stop) {
        const here = stopIn(plan, stop)!;
        const before = drifted(r.waited / secondsAt(here));
        r.waited += delta;
        const step = (drifted(r.waited / secondsAt(here)) - before) * r.drift;
        r.pose = { ...r.pose, x: r.pose.x - Math.sin(r.pose.yaw) * step, z: r.pose.z - Math.cos(r.pose.yaw) * step };
        if (r.waited >= secondsAt(here)) {
          const { after } = around(plan, stop);
          if (!after) useTour.setState({ playing: false, finished: true });
          else if (after.dissolve) {
            r.cutting = true;
            onStop(after.room);
          } else useTour.setState({ to: after.room });
        }
      }

      const next = enteredRoom(plan, visitor.room, r.pose.x, r.pose.z);
      if (next) enter(next);
    }

    const shown = aside.current;
    const spot = field.get(regarded.current);
    if (spot) {
      const to = regard(camera, spot, floorY(stay.home.floor), r.pose.x, r.pose.z, r.pose.yaw + shown.yaw);
      [shown.yawGoal, shown.pitchGoal] = [to.yaw - r.pose.yaw, to.pitch - r.pose.pitch];
    }
    const ease = still ? 1000 : spot ? REGARD_EASE : 14;
    shown.yaw = MathUtils.damp(shown.yaw, shown.yawGoal, ease, delta);
    shown.pitch = MathUtils.damp(shown.pitch, shown.pitchGoal, ease, delta);
    visitor.x = r.pose.x;
    visitor.z = r.pose.z;
    visitor.yaw = r.pose.yaw + shown.yaw;
    visitor.pitch = MathUtils.clamp(r.pose.pitch + shown.pitch, -MAX_PITCH, MAX_PITCH);
    camera.position.set(visitor.x, floorY(stay.home.floor) + EYE, visitor.z);
    camera.rotation.set(visitor.pitch, visitor.yaw, 0, 'YXZ');

    function advance(here: Ground, going: boolean, dt: number) {
      const leg = r.leg!;
      r.speed = pace(r.speed, leg.seconds - r.at, going, dt);
      const at = Math.min(leg.seconds, r.at + r.speed * dt);
      const pose = poseAt(leg, at);
      // Worked out to be clear, but doors or furniture may have loaded since: then look for another way.
      if (!isClear(here, pose.x, pose.z) && isClear(here, r.pose.x, r.pose.z)) {
        Object.assign(r, { leg: null, speed: 0 });
        return;
      }
      r.at = at;
      r.pose = pose;
    }

    function arrive(room: string) {
      Object.assign(r, { leg: null, speed: 0, arrived: room, waited: 0, drift: limits ? roomToDrift(limits, r.pose) : 0 });
      useTour.setState({ stepping: false, waiting: false });
      enter(room);
      if (room !== stop) onStop(room);
    }

    function enter(room: string) {
      if (visitor.room === room) return;
      visitor.room = room;
      onRoom(room);
    }
  }, -3);

  return null;
}

/** Eases in and out over the wait, as a share of the whole drift. */
const drifted = (part: number) => MathUtils.smootherstep(part, 0, 1);

/** How far the camera can drift forward from here without coming close to anything. */
function roomToDrift(ground: Ground, { x, z, yaw }: Pose): number {
  let far = 0;
  while (far < DRIFT && isClear(ground, x - Math.sin(yaw) * (far + 0.05), z - Math.cos(yaw) * (far + 0.05), 0.3)) far += 0.05;
  return far;
}
