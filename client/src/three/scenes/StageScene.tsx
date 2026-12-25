import { useThree } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { LANDSCAPE, PORTRAIT, type Shot } from '@/data/heroShots';
import { MODELS } from '@/data/models';
import type { SectionId } from '@/data/sections';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { DAY, hourAt, useHeroTimeline } from '@/store/heroTimeline';
import { useStage } from '@/store/stage';
import { ShotCamera } from '@/three/cameras/ShotCamera';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import { PipelineModel } from '@/three/models/PipelineModel';
import { Water } from '@/three/models/Water';

/** What a section does with the view: where the camera goes, and the hour. */
interface Turn {
  landscape: readonly Shot[];
  portrait: readonly Shot[];
  /** Read every frame, so scrolling never renders React. */
  progress: () => number;
  hour: () => number;
  /** Where along the shots the camera holds still for people who asked for less motion. */
  still: number;
}

const scrolled = () => useHeroTimeline.getState().progress;
const HERO: Turn = { landscape: LANDSCAPE, portrait: PORTRAIT, progress: scrolled, hour: () => hourAt(scrolled()), still: 0 };
/** Stands in for sections that aren't built: the corner of the building, late in the morning. */
const PLANNED: Turn = { ...HERO, progress: () => 0.36, hour: () => hourAt(0.36), still: 0.36 };
const TURNS: Partial<Record<SectionId, Turn>> = { hero: HERO };

const HOURS = [DAY.start, DAY.end] as const;

/** The building on the quay, for the whole homepage. Sections take turns with the camera and the sun. */
export default function StageScene({ active, fallback }: { active: boolean; fallback: ReactNode }) {
  const still = useReducedMotion();
  const id = useStage((s) => s.turn);
  const turn = TURNS[id] ?? PLANNED;
  return (
    <SceneCanvas active={active} fallback={fallback}>
      {/* A new turn begins with a new camera, already in its place. */}
      <TurnCamera key={id} turn={turn} still={still} />
      <Daylight hour={turn.hour} range={HOURS} surroundings="Site" still={still} />
      <PipelineModel model={MODELS.tower} building />
      <PipelineModel model={MODELS.site} />
      <Water />
      <Grade />
    </SceneCanvas>
  );
}

/** With reduced motion the camera holds one view and only the light changes. */
function TurnCamera({ turn, still }: { turn: Turn; still: boolean }) {
  const upright = useThree((s) => s.size.width / s.size.height < 0.9);
  return (
    <ShotCamera
      shots={upright ? turn.portrait : turn.landscape}
      progress={still ? () => turn.still : turn.progress}
      ease={still ? 0 : 0.35}
      drift={still ? 0 : 1.2}
    />
  );
}
