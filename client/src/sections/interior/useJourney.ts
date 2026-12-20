import { useEffect } from 'react';
import type { ApartmentPlan } from '@/data/apartments/plan';
import type { Stay } from '@/data/apartments/inside';
import { filesByDistance, type RoomFileId } from '@/data/apartments/roomFiles';
import { useExperience } from '@/store/experience';
import { useExplorer } from '@/store/explorer';
import { hourAt } from '@/store/heroTimeline';
import { arriveAt, useInterior } from '@/store/interior';
import { useRooms } from '@/store/rooms';

/** How long the view takes to cover or clear. The cover's own transition uses it too. */
export const FADE_MS = 350;
/** The camera's flight to the front door is 1.7 s; the view covers just before it lands. */
const FLIGHT_MS = 1250;

/** The files that have to be there before a room can be shown: everything seen without passing a door. */
export const filesInView = (plan: ApartmentPlan, room: string): RoomFileId[] =>
  filesByDistance(plan, room).filter((f) => f.doors === 0).map((f) => f.file);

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
  useEffect(() => {
    let current = true;
    const { getState, setState } = useInterior;
    const travel = async () => {
      const from = getState().shown;
      if (from?.home === stay?.home && from?.room === stay?.room) {
        setState({ covered: false });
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
  }, [stay, still]);

  // Leaving for another page altogether.
  useEffect(() => () => useInterior.setState({ shown: null, covered: false, looked: false }), []);
}
