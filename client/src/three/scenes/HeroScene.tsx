import { useThree } from '@react-three/fiber';
import { HERO_MODELS } from '@/data/models';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { DAY, hourAt, useHeroTimeline } from '@/store/heroTimeline';
import { ShotCamera, type Shot } from '@/three/cameras/ShotCamera';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import { PipelineModel } from '@/three/models/PipelineModel';
import { Water } from '@/three/models/Water';
import type { ReactNode } from 'react';

const progress = () => useHeroTimeline.getState().progress;
const hour = () => hourAt(progress());
const HOURS = [DAY.start, DAY.end] as const;

const LANDSCAPE: Shot[] = [
  { at: 0, position: [58, 3, 95], target: [-14, 20.8, 7], fov: 35 },
  { at: 0.36, position: [33, 15, 31], target: [3, 22, 4], fov: 36 },
  { at: 0.66, position: [-25.5, 37, 21.5], target: [2, 33, 4], fov: 38 },
  { at: 1, position: [-64, 12, 91], target: [-14, 20, 0], fov: 33 },
];
const PORTRAIT: Shot[] = [
  { at: 0, position: [56, 3.2, 108], target: [0, 14, 0], fov: 42 },
  { at: 0.36, position: [33, 13, 40], target: [5, 19, 4], fov: 46 },
  { at: 0.66, position: [-27, 38, 30], target: [-2, 31, 4], fov: 48 },
  { at: 1, position: [-58, 14, 118], target: [0, 14, 0], fov: 40 },
];

export default function HeroScene({ active, fallback }: { active: boolean; fallback: ReactNode }) {
  const still = useReducedMotion();
  return (
    <SceneCanvas active={active} fallback={fallback}>
      <HeroCamera still={still} />
      <Daylight hour={hour} range={HOURS} still={still} />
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
