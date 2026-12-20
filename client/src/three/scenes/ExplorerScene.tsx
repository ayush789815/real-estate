import { useMemo, useState, type ReactNode } from 'react';
import type { Object3D } from 'three';
import type { Stay } from '@/data/apartments/inside';
import { floorY } from '@/data/building';
import { MODELS } from '@/data/models';
import type { Place } from '@/data/places';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useExplorer } from '@/store/explorer';
import { DAY, hourAt } from '@/store/heroTimeline';
import { insideHour, useInterior } from '@/store/interior';
import { ExplorerCamera } from '@/three/cameras/ExplorerCamera';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import { HomeRooms } from '@/three/interior/HomeRooms';
import { PARTS } from '@/three/materials/parts';
import { PipelineModel } from '@/three/models/PipelineModel';
import { TowerMotion } from '@/three/models/TowerMotion';
import { TowerTargets } from '@/three/models/TowerTargets';
import { Water } from '@/three/models/Water';

const hour = () => (useInterior.getState().shown ? insideHour() : hourAt(useExplorer.getState().progress));
const HOURS = [DAY.start, DAY.end] as const;
/** Half the width of the area with sharp shadows, around one home. */
const HOME_RADIUS = 13;
const INSIDE_EXPOSURE = 1.8;

interface Props {
  place: Place;
  /** Where the address says the visitor stands inside the open home, if they do. */
  stay: Stay | null;
  onFloor: (floor: number) => void;
  onHome: (id: string) => void;
  /** The visitor, or the tour, came into another room. */
  onRoom: (room: string) => void;
  /** The tour came to another stop, or wants to be cut to it. */
  onStop: (room: string) => void;
  fallback: ReactNode;
}

/**
 * The building as something to turn, open, choose from and step into. Going
 * inside keeps this same scene: the light, the harbour and the building are
 * already there, and only the rooms are added.
 */
export default function ExplorerScene({ place, stay, onFloor, onHome, onRoom, onStop, fallback }: Props) {
  const still = useReducedMotion();
  const spread = useExplorer((s) => s.spread);
  const shown = useInterior((s) => s.shown);
  const [tower, setTower] = useState<Object3D | null>(null);
  // On the way out the address has changed, but the rooms are still in view.
  const inside = stay ?? shown;
  const focus = useMemo((): [number, number, number] | undefined => {
    if (!shown) return undefined;
    const { x0, x1, floor } = shown.home;
    return [(x0 + x1) / 2, floorY(floor) + 1.5, 0.8];
  }, [shown]);

  return (
    <SceneCanvas active fallback={fallback}>
      {!shown && <ExplorerCamera place={place} spread={spread} still={still} entering={stay !== null} />}
      <Daylight
        hour={hour}
        range={HOURS}
        focus={focus}
        radius={shown ? HOME_RADIUS : undefined}
        exposure={shown ? INSIDE_EXPOSURE : undefined}
        surroundings="Site"
        still={still}
      />
      <PipelineModel model={MODELS.explorer} building extension={PARTS} onModel={setTower} />
      <PipelineModel model={MODELS.site} />
      {tower && !shown && (
        <>
          <TowerMotion root={tower} place={place} spread={spread} still={still} />
          {!stay && <TowerTargets root={tower} place={place} spread={spread} onFloor={onFloor} onHome={onHome} />}
        </>
      )}
      {tower && inside && <HomeRooms tower={tower} stay={inside} shown={shown} still={still} onRoom={onRoom} onStop={onStop} />}
      <Water />
      <Grade />
    </SceneCanvas>
  );
}
