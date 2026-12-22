import { create } from 'zustand';
import { useInterior } from './interior';

interface DetailsState {
  /** The thing whose panel is open. */
  open: string | null;
  /** The thing under the pointer, or under the dot during mouse look. */
  pointed: string | null;
}

/** Which thing in the home someone is looking at closely. Not part of the address, which says where they stand. */
export const useDetails = create<DetailsState>(() => ({ open: null, pointed: null }));

export const openDetail = (id: string): void => {
  // The panel has buttons, so a held pointer is given back.
  if (document.pointerLockElement) document.exitPointerLock();
  useDetails.setState({ open: id });
  useInterior.setState({ opened: true });
};
export const closeDetail = (): void => {
  if (useDetails.getState().open) useDetails.setState({ open: null });
};
