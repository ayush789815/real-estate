import { useState, type ReactNode } from 'react';
import type { Object3D } from 'three';
import { MODELS } from '@/data/models';
import type { Place } from '@/data/places';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useExplorer } from '@/store/explorer';
import { DAY, hourAt } from '@/store/heroTimeline';
import { ExplorerCamera } from '@/three/cameras/ExplorerCamera';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import { PARTS } from '@/three/materials/parts';
import { PipelineModel } from '@/three/models/PipelineModel';
import { TowerMotion } from '@/three/models/TowerMotion';
import { TowerTargets } from '@/three/models/TowerTargets';
import { Water } from '@/three/models/Water';

const hour = () => hourAt(useExplorer.getState().progress);
const HOURS = [DAY.start, DAY.end] as const;

interface Props {
  place: Place;
  onFloor: (floor: number) => void;
  onHome: (id: string) => void;
  fallback: ReactNode;
}

/** The building as something to turn, open and choose from. Uses the hero's light, water and site. */
export default function ExplorerScene({ place, onFloor, onHome, fallback }: Props) {
  const still = useReducedMotion();
  const spread = useExplorer((s) => s.spread);
  const [tower, setTower] = useState<Object3D | null>(null);
  return (
    <SceneCanvas active fallback={fallback}>
      <ExplorerCamera place={place} spread={spread} still={still} />
      <Daylight hour={hour} range={HOURS} surroundings="Site" still={still} />
      <PipelineModel model={MODELS.explorer} building extension={PARTS} onModel={setTower} />
      <PipelineModel model={MODELS.site} />
      {tower && (
        <>
          <TowerMotion root={tower} place={place} spread={spread} still={still} />
          <TowerTargets root={tower} place={place} spread={spread} onFloor={onFloor} onHome={onHome} />
        </>
      )}
      <Water />
      <Grade />
    </SceneCanvas>
  );
}
