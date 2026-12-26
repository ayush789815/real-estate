import { useThree } from '@react-three/fiber';
import type { ReactNode } from 'react';
import { LIGHT_SHOTS, lightHour } from '@/data/featured';
import { LANDSCAPE, PORTRAIT, type Shot } from '@/data/heroShots';
import { MODELS } from '@/data/models';
import type { SectionId } from '@/data/sections';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { DAY, hourAt, useHeroTimeline } from '@/store/heroTimeline';
import { scrolled } from '@/store/scrolled';
import { useStage } from '@/store/stage';
import { ShotCamera } from '@/three/cameras/ShotCamera';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import { HomeFrames } from '@/three/models/HomeFrames';
import { PipelineModel } from '@/three/models/PipelineModel';
import { Water } from '@/three/models/Water';

/** What a section does with the view: where the camera goes, and the hour. */
interface Turn {
  landscape: readonly Shot[];
  portrait: readonly Shot[];
  /** Read every frame, so scrolling never renders React. */
  progress: () => number;
  hour: () => number;
  /** Where along the shots the camera stays for people who asked for less motion. Without it, it cuts from shot to shot. */
  still?: number;
}

const heroProgress = () => useHeroTimeline.getState().progress;
const HERO: Turn = { landscape: LANDSCAPE, portrait: PORTRAIT, progress: heroProgress, hour: () => hourAt(heroProgress()), still: 0 };
const light = () => scrolled.light ?? 0;
const LIGHT: Turn = { ...LIGHT_SHOTS, progress: light, hour: () => lightHour(light()) };
/** Stands in for sections that aren't built: the corner of the building, late in the morning. */
const PLANNED: Turn = { ...HERO, progress: () => 0.36, hour: () => hourAt(0.36), still: 0.36 };
const TURNS: Partial<Record<SectionId, Turn>> = { hero: HERO, light: LIGHT };

const HOURS = [DAY.start, DAY.end] as const;

/** The building on the quay, for the whole homepage. Sections take turns with the camera and the sun. */
export default function StageScene({ active, fallback }: { active: boolean; fallback: ReactNode }) {
  const still = useReducedMotion();
  const id = useStage((s) => s.turn);
  const turn = TURNS[id] ?? PLANNED;
  return (
    <SceneCanvas active={active} fallback={fallback}>
      <TurnCamera turn={turn} still={still} />
      <Daylight hour={turn.hour} range={HOURS} surroundings="Site" still={still} />
      <PipelineModel model={MODELS.tower} building />
      <PipelineModel model={MODELS.site} />
      <HomeFrames />
      <Water />
      <Grade />
    </SceneCanvas>
  );
}

const joined = () => useStage.getState().joined;

/** The shot nearest to a moment, for a camera that doesn't travel. */
const cut = (shots: readonly Shot[], progress: number) => shots.reduce((at, s, i) => (progress >= (at + s.at) / 2 && i > 0 ? s.at : at), 0);

/** With reduced motion the camera never travels: it holds one view, or cuts. */
function TurnCamera({ turn, still }: { turn: Turn; still: boolean }) {
  const upright = useThree((s) => s.size.width / s.size.height < 0.9);
  const shots = upright ? turn.portrait : turn.landscape;
  return (
    <ShotCamera
      shots={shots}
      progress={still ? () => turn.still ?? cut(shots, turn.progress()) : turn.progress}
      ease={still ? 0 : 0.35}
      drift={still ? 0 : 1.2}
      glides={joined}
    />
  );
}
