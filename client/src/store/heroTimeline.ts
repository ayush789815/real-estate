import { create } from 'zustand';

/** The hero's day, in solar hours. Scroll position maps linearly onto it. */
export const DAY = { start: 6.8, end: 18.25 } as const;

export const hourAt = (progress: number) => DAY.start + (DAY.end - DAY.start) * progress;
export const progressAt = (hour: number) => (hour - DAY.start) / (DAY.end - DAY.start);

interface HeroTimeline {
  /** 0..1 through the hero. Read it with getState() or subscribe(); it changes every scroll frame. */
  progress: number;
  setProgress: (progress: number) => void;
}

export const useHeroTimeline = create<HeroTimeline>((set) => ({
  progress: 0,
  setProgress: (progress) => set({ progress }),
}));
