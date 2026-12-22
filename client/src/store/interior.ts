import { gsap } from 'gsap';
import { create } from 'zustand';
import type { Stay } from '@/data/apartments/inside';
import { SUN_BAKE_HOUR } from '@/data/sunPath';

export type TimeOfDay = 'day' | 'evening';

/** Solar hours the rooms are lit for. Finished rooms have their light prepared for exactly these. */
export const INSIDE_HOURS: Record<TimeOfDay, number> = { day: SUN_BAKE_HOUR, evening: 18 };
/** From this hour on, someone coming in from the explorer finds the lamps on. */
const DUSK = 17;

interface InteriorState {
  /** What the 3D view shows. It follows the address a moment later, once the view is covered. */
  shown: Stay | null;
  covered: boolean;
  time: TimeOfDay;
  /** Radians to turn by, asked for with a button. A new object each time. */
  turn: { by: number } | null;
  /** The pointer is held and looks around by itself, until Escape. */
  held: boolean;
  /** Asks the browser to hold the pointer, which it may refuse. Null when there is no view to hold it. */
  hold: (() => Promise<void>) | null;
  /** Someone has found out how to look around, and how to walk. */
  looked: boolean;
  walked: boolean;
  /** … and that things can be opened. */
  opened: boolean;
  /** Goes up to bring the view back to where the address says, when the address itself doesn't change. */
  recalls: number;
}

export const useInterior = create<InteriorState>(() => ({ shown: null, covered: false, time: 'day', turn: null, held: false, hold: null, looked: false, walked: false, opened: false, recalls: 0 }));

/** The hour right now. Outside the store, because it changes every frame while the light moves. */
const clock = { hour: INSIDE_HOURS.day };
export const insideHour = () => clock.hour;

export function arriveAt(hour: number): void {
  const time = hour >= DUSK ? 'evening' : 'day';
  gsap.killTweensOf(clock);
  clock.hour = INSIDE_HOURS[time];
  useInterior.setState({ time });
}

/** Runs the afternoon past in a moment, or cuts to it for people who prefer less motion. */
export function setTimeOfDay(time: TimeOfDay, still: boolean): void {
  useInterior.setState({ time });
  gsap.to(clock, { hour: INSIDE_HOURS[time], duration: still ? 0 : 1.8, ease: 'power1.inOut', overwrite: true });
}
