import { create } from 'zustand';

interface TourState {
  /** Goes from stop to stop by itself. */
  playing: boolean;
  /** Finishes the way to one stop, asked for with a button, and waits there. */
  stepping: boolean;
  /** The stop the camera is on its way to. Null once the address has caught up. */
  to: string | null;
  /** Held up by a room that is still loading. */
  waiting: boolean;
  /** The last stop has been seen. */
  finished: boolean;
}

const START: TourState = { playing: false, stepping: false, to: null, waiting: false, finished: false };

/** The guided tour. Which stop it is at is in the address, not here. */
export const useTour = create<TourState>(() => START);
export const playTour = (): void => useTour.setState({ ...START, playing: true });
export const pauseTour = (): void => useTour.setState({ playing: false, stepping: false });
export const resetTour = (): void => useTour.setState(START);
