import { Suspense, lazy, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { insidePath, tourPath, type Stay } from '@/data/apartments/inside';
import { floorPath, homePath, type Place } from '@/data/places';
import { withRooms } from '@/data/rooms';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { Cover } from '@/sections/interior/Cover';
import { InsideControls } from '@/sections/interior/InsideControls';
import { TourControls } from '@/sections/interior/TourControls';
import { useJourney } from '@/sections/interior/useJourney';
import { useExperience } from '@/store/experience';
import { useExplorer } from '@/store/explorer';
import { useInterior } from '@/store/interior';
import { SceneBoundary } from '@/three/core/SceneBoundary';
import { DayTrack } from '@/ui/DayTrack';
import { SceneFallback } from '@/ui/SceneFallback';
import { ScenePaused } from '@/ui/ScenePaused';
import { Details } from './Details';
import { Elevation } from './Elevation';
import { ViewControls } from './ViewControls';

const ExplorerScene = lazy(() => import('@/three/scenes/ExplorerScene'));

/** Shade only where the clock and the buttons sit. */
const SCRIM = [
  'radial-gradient(25rem 17rem at 100% 100%, rgb(12 32 40 / 0.88), rgb(12 32 40 / 0.55) 55%, transparent)',
  'linear-gradient(to top, rgb(12 32 40 / 0.5), transparent 9rem)',
].join(', ');

/**
 * The building in 3D beside a drawing of the same building. Either one opens a
 * floor and then a home, and each shows what the other is pointing at.
 * On small screens the model stays at the top while the rest scrolls.
 * Inside a home the same 3D view fills the window and the panel makes way.
 */
export function Explorer({ place, stay }: { place: Place; stay: Stay | null }) {
  useJourney(stay, useReducedMotion());
  const shown = useInterior((s) => s.shown);
  const navigate = useNavigate();
  const setProgress = useExplorer((s) => s.setProgress);
  const setSceneError = useExperience((s) => s.setSceneError);
  const failed = useExperience((s) => s.sceneError === 'download' || s.sceneError === 'unsupported');
  const openFloor = useCallback((floor: number) => void navigate(floorPath(floor)), [navigate]);
  const openHome = useCallback((id: string) => void navigate(homePath(id)), [navigate]);
  // The view is already there, so the address follows it. Back still leads out of the home, not through every room.
  // On the tour the address names stops, not the rooms in between.
  const enterRoom = useCallback(
    (room: string) => {
      const { shown: here } = useInterior.getState();
      if (!here) return;
      useInterior.setState({ shown: { ...here, room } });
      if (!here.tour) void navigate(withRooms(insidePath(here.home.id, room)), { replace: true });
    },
    [navigate],
  );
  const goToStop = useCallback(
    (room: string) => {
      const { shown: here } = useInterior.getState();
      if (here) void navigate(withRooms(tourPath(here.home.id, room)), { replace: true });
    },
    [navigate],
  );

  return (
    <div className={shown ? 'h-svh' : 'beside:grid beside:h-svh beside:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_28rem] short:grid-cols-[minmax(0,1fr)_min(21rem,46vw)]'}>
      <Cover stay={stay} />
      <section
        aria-label={shown ? 'Inside the home' : '3D view of the building'}
        className={`overflow-hidden bg-water text-white ${shown ? 'relative h-svh' : 'sticky top-0 z-10 h-[54svh] beside:relative beside:h-auto'}`}
      >
        {/* Labels in the view stay below the controls. */}
        <div className="absolute inset-0 isolate">
          <SceneBoundary fallback={<SceneFallback />} onError={() => setSceneError('download')}>
            <Suspense fallback={null}>
              <ExplorerScene place={place} stay={stay} onFloor={openFloor} onHome={openHome} onRoom={enterRoom} onStop={goToStop} fallback={<SceneFallback />} />
            </Suspense>
          </SceneBoundary>
        </div>
        <ScenePaused />
        {!failed && shown && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-[#0c2028]/60 to-transparent" />
            {/* What can be done changes with the address, not a moment later with the view. */}
            {(stay ?? shown).tour ? <TourControls stay={stay ?? shown} /> : <InsideControls stay={stay ?? shown} />}
          </>
        )}
        {!failed && !shown && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-[#0c2028]/50 to-transparent" />
            <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block short:hidden" style={{ background: SCRIM }} />
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-[#0c2028]/60 to-transparent sm:hidden" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-edge pb-4 md:pb-10">
              <ViewControls whole={place.floor === null} />
              <div className="hidden w-60 sm:block xl:w-72 short:hidden">
                <DayTrack store={useExplorer} onSeek={setProgress} />
              </div>
            </div>
          </>
        )}
        <p className="sr-only">
          {shown
            ? 'A 3D view from inside the home. The Rooms or Stops button lists every place as a link.'
            : 'A 3D model of the building that can be turned and opened floor by floor. The panel after it has the same floors and homes as links.'}
        </p>
      </section>
      {!shown && (
        // Links that get the keyboard's focus come out from under the view, which stays at the top on small screens.
        <section aria-label="Floors and homes" className="[&_:focus-visible]:outline-water [&_a]:scroll-mt-[calc(54svh+1rem)] [&_a]:scroll-mb-4 beside:[&_a]:scroll-mt-20 flex flex-col gap-7 px-edge pt-7 pb-10 beside:overflow-y-auto beside:px-9 beside:pt-9 beside:pb-7 short:px-5 short:pt-4">
          <Details place={place} />
          <Elevation place={place} />
          {!failed && (
            <div className="sm:hidden short:block">
              <DayTrack store={useExplorer} onSeek={setProgress} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
