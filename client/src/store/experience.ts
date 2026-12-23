import { create } from 'zustand';
import type { ModelStatus } from '@/data/modelSets';
import { buildLadder, pinnedQuality, recallLevel, rememberLevel, startingTier, type QualityLevel, type QualityTier } from '@/three/core/quality';

/** Why the 3D view isn't running. Wording lives in ui/SceneFallback. */
export type SceneError = 'unsupported' | 'download' | 'paused';

interface ExperienceState {
  /** Quality levels this device can move between, best first. */
  ladder: QualityLevel[];
  /** Where on the ladder it is now. */
  level: number;
  quality: QualityTier;
  dpr: number;
  /** The day's reflections have been prepared. */
  lightReady: boolean;
  /** First frames of the active scene have been drawn with their final light. */
  sceneReady: boolean;
  /** Set when the 3D view cannot run; the interface switches to its fallback. */
  sceneError: SceneError | null;
  /** What the building on screen is, read from its own file. */
  modelStatus: ModelStatus;
  setLevel: (level: number) => void;
  setLightReady: (ready: boolean) => void;
  setSceneReady: (ready: boolean) => void;
  setSceneError: (error: SceneError | null) => void;
  setModelStatus: (status: ModelStatus) => void;
}

const ladder = buildLadder(startingTier(), window.devicePixelRatio);
const start = pinnedQuality() ? 0 : recallLevel(ladder);

export const useExperience = create<ExperienceState>((set) => ({
  ladder,
  level: start,
  quality: ladder[start].tier,
  dpr: ladder[start].dpr,
  lightReady: false,
  sceneReady: false,
  sceneError: null,
  modelStatus: 'placeholder',
  setLevel: (wanted) =>
    set((s) => {
      const level = Math.min(s.ladder.length - 1, Math.max(0, wanted));
      const next = s.ladder[level];
      rememberLevel(next);
      return { level, quality: next.tier, dpr: next.dpr };
    }),
  setLightReady: (lightReady) => set({ lightReady }),
  setSceneReady: (sceneReady) => set({ sceneReady }),
  setSceneError: (sceneError) => set({ sceneError }),
  setModelStatus: (modelStatus) => set({ modelStatus }),
}));
