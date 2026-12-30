import { useFrame } from '@react-three/fiber';
import { gsap } from 'gsap';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type Object3D } from 'three';
import { LIFT, spreadOffset } from '@/data/explorerViews';
import { HOMES } from '@/data/homes';
import type { Place } from '@/data/places';
import { useExplorer } from '@/store/explorer';
import { shadowRequest } from '@/three/core/frameClock';
import { daylightUniforms } from '@/three/daylight/uniforms';
import { PART_COUNT, homePart, partState, storeyPart } from '@/three/materials/parts';

interface Props {
  /** The explorer model, whose storeys carry their floor number. */
  root: Object3D;
  place: Place;
  spread: boolean;
  still: boolean;
}

export function findStoreys(root: Object3D): Map<number, Object3D> {
  const storeys = new Map<number, Object3D>();
  root.traverse((object) => {
    const { floor, unit } = object.userData as { floor?: number; unit?: string };
    if (floor !== undefined && unit === undefined && !storeys.has(floor)) storeys.set(floor, object);
  });
  return storeys;
}

/** Moves the building's storeys and shows which floor and home are chosen. Draws nothing itself. */
export function TowerMotion({ root, place, spread, still }: Props) {
  const storeys = useMemo(() => findStoreys(root), [root]);
  const open = place.floor;
  const chosen = place.home?.id ?? null;

  const arrived = useRef(false);
  useEffect(
    () => () => {
      arrived.current = false;
    },
    [],
  );

  // Storeys above the open floor lift away from the top down, and settle back from the bottom up.
  useEffect(() => {
    const top = Math.max(...storeys.keys());
    // Nobody has seen the building whole yet, so there is nothing to lift off.
    const cut = still || !arrived.current;
    arrived.current = true;
    const timeline = gsap.timeline({ onUpdate: () => void (shadowRequest.wanted = true) });
    for (const [floor, object] of storeys) {
      const lifted = open !== null && floor > open;
      const y = lifted ? LIFT : open === null && spread ? spreadOffset(floor) : 0;
      if (!lifted) object.visible = true;
      if (object.position.y === y && object.visible !== lifted) continue;
      timeline.to(
        object.position,
        {
          y,
          duration: cut ? 0 : 1.5,
          ease: lifted ? 'power3.in' : 'power3.inOut',
          onComplete: () => {
            object.visible = !lifted;
            shadowRequest.wanted = true;
          },
        },
        cut ? 0 : (lifted ? top - floor : floor) * 0.045,
      );
    }
    return () => void timeline.kill();
  }, [storeys, open, spread, still]);

  // Leave the model as it was found: it is kept for a moment and may be shown again.
  useEffect(
    () => () => {
      for (const object of storeys.values()) {
        object.position.y = 0;
        object.visible = true;
      }
      for (const part of partState) part.set(0, 0, 0, 0);
    },
    [storeys],
  );

  const goals = useMemo(() => new Float32Array(PART_COUNT * 3), []);
  useFrame((_, delta) => {
    const { hover } = useExplorer.getState();
    // The same glow that reads gently by day would wash out a room after dark.
    const strength = MathUtils.lerp(1, 0.22, daylightUniforms.uLamps.value);
    const set = (part: number | undefined, highlight: number, grey: number, opened: number) => {
      if (part !== undefined) goals.set([highlight * strength, grey, opened], part * 3);
    };
    for (const floor of storeys.keys()) {
      const pointed = open === null && hover?.floor === floor;
      set(storeyPart(floor), pointed ? 0.35 : 0, 0, floor === open ? 1 : 0);
    }
    for (const home of HOMES) {
      const sold = home.status === 'sold';
      if (open === null) {
        const pointed = hover?.floor === home.floor;
        set(homePart(home.id), pointed ? 0.6 : 0, spread && sold ? 0.7 : 0, 0);
      } else if (home.floor === open) {
        const pointed = hover?.home === home.id;
        const highlight = home.id === chosen ? 0.6 : pointed ? 0.4 : 0;
        set(homePart(home.id), highlight, sold && highlight === 0 ? 0.8 : 0, 1);
      } else {
        set(homePart(home.id), 0, 0, 0);
      }
    }
    const step = Math.min(delta, 0.1);
    const speed = still ? 1000 : 9;
    partState.forEach((part, i) => {
      part.x = MathUtils.damp(part.x, goals[i * 3], speed, step);
      part.y = MathUtils.damp(part.y, goals[i * 3 + 1], speed, step);
      part.z = MathUtils.damp(part.z, goals[i * 3 + 2], still ? 1000 : 3, step);
    });
  }, -2);

  return null;
}
