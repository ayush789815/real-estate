import { useThree } from '@react-three/fiber';
import { LANDSCAPE, PORTRAIT } from '@/data/heroShots';
import { HERO_MODELS } from '@/data/models';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { DAY, hourAt, useHeroTimeline } from '@/store/heroTimeline';
import { ShotCamera } from '@/three/cameras/ShotCamera';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import { PipelineModel } from '@/three/models/PipelineModel';
import { Water } from '@/three/models/Water';
import type { ReactNode } from 'react';

const progress = () => useHeroTimeline.getState().progress;
const hour = () => hourAt(progress());
const HOURS = [DAY.start, DAY.end] as const;

export default function HeroScene({ active, fallback }: { active: boolean; fallback: ReactNode }) {
  const still = useReducedMotion();
  return (
    <SceneCanvas active={active} fallback={fallback}>
      <HeroCamera still={still} />
      <Daylight hour={hour} range={HOURS} surroundings="Site" still={still} />
      <PipelineModel model={HERO_MODELS.tower} building />
      <PipelineModel model={HERO_MODELS.site} />
      <Water />
      <Grade />
    </SceneCanvas>
  );
}

/** With reduced motion the camera holds one view and only the light changes. */
function HeroCamera({ still }: { still: boolean }) {
  const portrait = useThree((s) => s.size.width / s.size.height < 0.9);
  const shots = portrait ? PORTRAIT : LANDSCAPE;
  return <ShotCamera shots={shots} progress={still ? () => 0 : progress} ease={still ? 0 : 0.35} drift={still ? 0 : 1.2} />;
}
