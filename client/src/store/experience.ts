import { create } from 'zustand';
import type { ModelStatus } from '@/data/modelSets';
import { buildLadder, detectQuality, type QualityLevel, type QualityTier } from '@/three/core/quality';

/** Why the 3D view isn't running. Wording lives in ui/SceneFallback. */
export type SceneError = 'unsupported' | 'download' | 'paused';

interface ExperienceState {
  /** Quality levels this device can move between, best first. */
  ladder: QualityLevel[];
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

const ladder = buildLadder(detectQuality(), window.devicePixelRatio);

export const useExperience = create<ExperienceState>((set) => ({
  ladder,
  quality: ladder[0].tier,
  dpr: ladder[0].dpr,
  lightReady: false,
  sceneReady: false,
  sceneError: null,
  modelStatus: 'placeholder',
  setLevel: (level) =>
    set((s) => {
      const next = s.ladder[Math.min(s.ladder.length - 1, Math.max(0, level))];
      return { quality: next.tier, dpr: next.dpr };
    }),
  setLightReady: (lightReady) => set({ lightReady }),
  setSceneReady: (sceneReady) => set({ sceneReady }),
  setSceneError: (sceneError) => set({ sceneError }),
  setModelStatus: (modelStatus) => set({ modelStatus }),
}));
