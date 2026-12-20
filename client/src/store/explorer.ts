import { create } from 'zustand';

/** A floor or home under the pointer, in the 3D view or in the drawing beside it. */
export interface Hover {
  floor: number;
  home: string | null;
}

/** A turn of the camera asked for with a button rather than by dragging. */
export interface Nudge {
  /** Radians around the building. */
  turn: number;
  /** Multiplies the distance. */
  zoom: number;
}

interface ExplorerState {
  /** 0..1 through the day; see DAY in store/heroTimeline. */
  progress: number;
  hover: Hover | null;
  /** Storeys drawn apart, while no floor is open. */
  spread: boolean;
  nudge: Nudge | null;
  setProgress: (progress: number) => void;
  setHover: (hover: Hover | null) => void;
  setSpread: (spread: boolean) => void;
  setNudge: (nudge: Nudge) => void;
}

/** What the visitor is doing in the explorer. Which floor and home are open is kept in the address instead. */
export const useExplorer = create<ExplorerState>((set) => ({
  progress: 0.64,
  hover: null,
  spread: false,
  nudge: null,
  setProgress: (progress) => set({ progress }),
  setHover: (hover) =>
    set((s) => (s.hover?.floor === hover?.floor && s.hover?.home === hover?.home ? s : { hover })),
  setSpread: (spread) => set({ spread }),
  setNudge: (nudge) => set({ nudge }),
}));
