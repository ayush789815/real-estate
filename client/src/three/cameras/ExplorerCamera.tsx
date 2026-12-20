import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { gsap } from 'gsap';
import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { EXPLORER_FOV, approachTo, viewOf, type View } from '@/data/explorerViews';
import type { Place } from '@/data/places';
import { useExplorer } from '@/store/explorer';

interface Props {
  place: Place;
  spread: boolean;
  still: boolean;
  /** On the way into the open home. */
  entering?: boolean;
}

/** Lowest angle from the harbour, and from behind, where trees stand in the way. */
const LOWEST = { front: 1.52, rear: 1.2 };
const lowestAt = (azimuth: number) =>
  MathUtils.lerp(LOWEST.front, LOWEST.rear, MathUtils.smoothstep(-Math.cos(azimuth), -0.1, 0.6));

const flat = ({ target: [x, y, z], azimuth, polar, radius }: View) => ({ x, y, z, azimuth, polar, radius });

/** Orbit around the building by hand, and travel along an arc whenever another floor or home is opened. */
export function ExplorerCamera({ place, spread, still, entering = false }: Props) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const travel = useRef<gsap.core.Tween | null>(null);
  const arrived = useRef(false);
  /** Once someone has turned the building themselves, resizing leaves their view alone. */
  const touched = useRef(false);
  const shown = useRef<string | null>(null);

  const go = useCallback(
    (goal: ReturnType<typeof flat>, duration: number) => {
      const orbit = controls.current;
      if (!orbit) return;
      travel.current?.kill();
      const from = new Vector3().subVectors(camera.position, orbit.target);
      const state = {
        x: orbit.target.x,
        y: orbit.target.y,
        z: orbit.target.z,
        azimuth: Math.atan2(from.x, from.z),
        polar: Math.acos(MathUtils.clamp(from.y / from.length(), -1, 1)),
        radius: from.length(),
      };
      // Turn the short way round.
      const turn = MathUtils.euclideanModulo(goal.azimuth - state.azimuth + Math.PI, Math.PI * 2) - Math.PI;
      const pose = () => {
        orbit.target.set(state.x, state.y, state.z);
        // Set here as well as each frame, or a cut from behind is held at the rear limit.
        orbit.maxPolarAngle = lowestAt(state.azimuth);
        camera.position.setFromSphericalCoords(state.radius, state.polar, state.azimuth).add(orbit.target);
        camera.lookAt(orbit.target);
      };
      const end = { ...goal, azimuth: state.azimuth + turn };
      if (duration === 0) {
        Object.assign(state, end);
        pose();
        return;
      }
      travel.current = gsap.to(state, { ...end, duration, ease: 'power2.inOut', onUpdate: pose });
    },
    [camera],
  );

  useEffect(() => {
    camera.fov = EXPLORER_FOV;
    camera.updateProjectionMatrix();
    return () => void travel.current?.kill();
  }, [camera]);

  useEffect(() => {
    const key = `${place.floor}/${place.home?.id}/${spread}/${entering}`;
    const resized = shown.current === key;
    shown.current = key;
    if (resized && touched.current) return;
    touched.current = false;
    const cut = still || resized || !arrived.current;
    arrived.current = true;
    const goal = entering && place.home ? approachTo(place.home, aspect) : viewOf(place, spread, aspect);
    go(flat(goal), cut ? 0 : 1.7);
  }, [place, spread, aspect, still, entering, go]);

  useEffect(
    () =>
      useExplorer.subscribe(({ nudge }, before) => {
        const orbit = controls.current;
        if (!nudge || nudge === before.nudge || !orbit) return;
        touched.current = true;
        const { x, y, z } = orbit.target;
        const azimuth = orbit.getAzimuthalAngle() + nudge.turn;
        const radius = MathUtils.clamp(orbit.getDistance() * nudge.zoom, orbit.minDistance, orbit.maxDistance);
        go({ x, y, z, azimuth, polar: Math.min(orbit.getPolarAngle(), lowestAt(azimuth)), radius }, still ? 0 : 0.5);
      }),
    [go, still],
  );

  useFrame(() => {
    const orbit = controls.current;
    if (orbit) orbit.maxPolarAngle = lowestAt(orbit.getAzimuthalAngle());
  }, -3);

  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      enableDamping={!still}
      dampingFactor={0.08}
      rotateSpeed={0.55}
      zoomSpeed={0.7}
      enabled={!entering}
      minDistance={entering ? 4 : 16}
      maxDistance={260}
      minPolarAngle={0.12}
      onStart={() => {
        touched.current = true;
        travel.current?.kill();
      }}
    />
  );
}
