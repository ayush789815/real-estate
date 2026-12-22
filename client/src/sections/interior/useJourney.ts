import { useEffect } from 'react';
import type { Stay } from '@/data/apartments/inside';
import { filesInView, type RoomFileId } from '@/data/apartments/roomFiles';
import { useExperience } from '@/store/experience';
import { useExplorer } from '@/store/explorer';
import { hourAt } from '@/store/heroTimeline';
import { arriveAt, useInterior } from '@/store/interior';
import { useRooms } from '@/store/rooms';
import { resetTour } from '@/store/tour';
import { visitor } from '@/store/visitor';

/** How long the view takes to cover or clear. The cover's own transition uses it too. */
export const FADE_MS = 350;
/** The camera's flight to the front door is 1.7 s; the view covers just before it lands. */
const FLIGHT_MS = 1250;

const wait = (ms: number) => new Promise<void>((done) => window.setTimeout(done, ms));
const frames = async (count: number) => {
  for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
};

/** Resolves once the building is on screen and these rooms have arrived. */
function loaded(files: readonly RoomFileId[]): Promise<void> {
  const ready = () => useExperience.getState().sceneReady && files.every((f) => useRooms.getState().states[f]?.status === 'ready');
  return new Promise((done) => {
    const check = () => {
      if (!ready()) return;
      stopRooms();
      stopScene();
      done();
    };
    const stopRooms = useRooms.subscribe(check);
    const stopScene = useExperience.subscribe(check);
    check();
  });
}

/** Moves keyboard and screen reader users along, unless they are already somewhere useful. */
function settleFocus(id: string): void {
  if (!document.activeElement || document.activeElement === document.body) document.getElementById(id)?.focus({ preventScroll: true });
}

export const ROOM_HEADING = 'room-name';
export const ENTER_LINK = 'enter-home';

/**
 * Brings the 3D view to where the address says the visitor is: fly, cover the
 * view, change what it shows, uncover. A new address at any point starts over
 * from whatever is on screen, so Back always works.
 */
export function useJourney(stay: Stay | null, still: boolean): void {
  const recalls = useInterior((s) => s.recalls);
  useEffect(() => {
    let current = true;
    const { getState, setState } = useInterior;
    const travel = async () => {
      const from = getState().shown;
      if (from?.home === stay?.home && from?.room === stay?.room) {
        // Already there. Walking and the tour take over from each other on the spot.
        setState({ shown: stay, covered: false });
        if (stay && !stay.tour) resetTour();
        if (from?.tour === stay?.tour) return;
        await frames(1);
        if (current && stay) settleFocus(ROOM_HEADING);
        return;
      }
      const flying = stay && !from && !still && useExperience.getState().sceneReady;
      if (flying) await wait(FLIGHT_MS);
      if (!current) return;
      setState({ covered: true });
      await wait(still ? 0 : FADE_MS);
      if (!current) return;
      if (stay) await loaded(filesInView(stay.plan, stay.room));
      if (!current) return;
      if (stay && !from) arriveAt(hourAt(useExplorer.getState().progress));
      setState({ shown: stay });
      if (!stay?.tour) resetTour();
      if (!stay) visitor.home = '';
      window.scrollTo({ top: 0, behavior: 'instant' });
      // The first frame after a change sets up shadows and the new canvas size.
      await frames(4);
      if (!current) return;
      setState({ covered: false });
      settleFocus(stay ? ROOM_HEADING : ENTER_LINK);
    };
    void travel();
    return () => {
      current = false;
    };
  }, [stay, still, recalls]);

  // Leaving for another page altogether.
  useEffect(
    () => () => {
      useInterior.setState({ shown: null, covered: false, held: false, looked: false, walked: false, opened: false });
      resetTour();
      visitor.home = '';
    },
    [],
  );
}
