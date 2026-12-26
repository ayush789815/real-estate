import { useMemo, type ReactNode } from 'react';
import { floorY, orielSpan } from '@/data/building';
import { DAY } from '@/data/day';
import type { Home } from '@/data/homes';
import { MODELS } from '@/data/models';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useExplorer } from '@/store/explorer';
import { hourAt } from '@/store/heroTimeline';
import { BayCamera } from '@/three/cameras/BayCamera';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import { PipelineModel } from '@/three/models/PipelineModel';
import { Water } from '@/three/models/Water';

/** The hour chosen in the explorer, so the light stays the same on the way here and back. */
const hour = () => hourAt(useExplorer.getState().progress);
const HOURS = [DAY.start, DAY.end] as const;

/** The harbour from the bay of one home, at that home's real height. */
export default function BayScene({ home, active, fallback }: { home: Home; active: boolean; fallback: ReactNode }) {
  const still = useReducedMotion();
  const focus = useMemo((): [number, number, number] => {
    const [a, b] = orielSpan(home);
    return [(a + b) / 2, floorY(home.floor), 14];
  }, [home]);
  return (
    <SceneCanvas active={active} fallback={fallback}>
      <BayCamera home={home} still={still} />
      <Daylight hour={hour} range={HOURS} focus={focus} radius={30} surroundings="Site" still={still} />
      <PipelineModel model={MODELS.tower} building />
      <PipelineModel model={MODELS.site} />
      <Water />
      <Grade />
    </SceneCanvas>
  );
}
