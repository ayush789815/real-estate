import { create } from 'zustand';
import type { SectionId } from '../data/sections.ts';

/**
 * The homepage has one 3D view, behind the page. Sections that leave it
 * uncovered take turns with it; this keeps track of whose turn it is.
 */
interface StageState {
  /** Sections that show the view and are on screen, or nearly. Nothing is drawn while there are none. */
  near: readonly SectionId[];
  /** The one across the middle of the screen, if it shows the view. */
  middle: SectionId | null;
  /** The one along the top of the screen, behind the menu, if it shows the view. */
  top: SectionId | null;
  turn: SectionId;
  /** The view passed straight from one section to the next, in plain sight. */
  joined: boolean;
  /** Someone has come near the section that takes the building apart, which needs a model of its own. */
  approached: boolean;
  report: (id: SectionId, where: { near?: boolean; middle?: boolean; top?: boolean }) => void;
}

/** The section in the middle has it. Otherwise it stays where it is for as long as that can be seen. */
export function whoseTurn(turn: SectionId, near: readonly SectionId[], middle: SectionId | null): SectionId {
  if (middle && near.includes(middle)) return middle;
  return near.includes(turn) || near.length === 0 ? turn : near[0];
}

/** What a section says about one place on the screen: it came, it went, or nothing. */
const held = (now: SectionId | null, id: SectionId, there?: boolean) => (there === undefined ? now : there ? id : now === id ? null : now);

export const useStage = create<StageState>((set) => ({
  near: [],
  middle: null,
  top: null,
  turn: 'hero',
  joined: false,
  approached: false,
  report: (id, where) =>
    set((s) => {
      const near = where.near === undefined ? s.near : where.near ? [...s.near.filter((n) => n !== id), id] : s.near.filter((n) => n !== id);
      const middle = held(s.middle, id, where.middle);
      const turn = whoseTurn(s.turn, near, middle);
      return { near, middle, top: held(s.top, id, where.top), turn, joined: turn === s.turn ? s.joined : near.includes(s.turn) };
    }),
}));
