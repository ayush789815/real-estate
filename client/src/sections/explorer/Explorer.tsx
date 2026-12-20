import { Suspense, lazy, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { floorPath, homePath, type Place } from '@/data/places';
import { useExperience } from '@/store/experience';
import { useExplorer } from '@/store/explorer';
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
 */
export function Explorer({ place }: { place: Place }) {
  const navigate = useNavigate();
  const setProgress = useExplorer((s) => s.setProgress);
  const setSceneError = useExperience((s) => s.setSceneError);
  const failed = useExperience((s) => s.sceneError === 'download' || s.sceneError === 'unsupported');
  const openFloor = useCallback((floor: number) => void navigate(floorPath(floor)), [navigate]);
  const openHome = useCallback((id: string) => void navigate(homePath(id)), [navigate]);

  return (
    <div className="beside:grid beside:h-svh beside:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_28rem] short:grid-cols-[minmax(0,1fr)_21rem]">
      <section aria-label="3D view of the building" className="sticky top-0 z-10 h-[54svh] overflow-hidden bg-water text-white beside:relative beside:h-auto">
        <div className="absolute inset-0">
          <SceneBoundary fallback={<SceneFallback />} onError={() => setSceneError('download')}>
            <Suspense fallback={null}>
              <ExplorerScene place={place} onFloor={openFloor} onHome={openHome} fallback={<SceneFallback />} />
            </Suspense>
          </SceneBoundary>
        </div>
        <ScenePaused />
        {!failed && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-linear-to-b from-[#0c2028]/50 to-transparent" />
            <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block short:hidden" style={{ background: SCRIM }} />
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-[#0c2028]/60 to-transparent sm:hidden" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-5 pb-4 md:px-12 md:pb-10">
              <ViewControls whole={place.floor === null} />
              <div className="hidden w-60 sm:block xl:w-72 short:hidden">
                <DayTrack store={useExplorer} onSeek={setProgress} />
              </div>
            </div>
          </>
        )}
        <p className="sr-only">
          A 3D model of the building that can be turned and opened floor by floor. The panel after it has the same
          floors and homes as links.
        </p>
      </section>
      <section aria-label="Floors and homes" className="[&_:focus-visible]:outline-water flex flex-col gap-7 px-5 pt-7 pb-10 md:px-12 beside:overflow-y-auto beside:px-9 beside:pt-9 beside:pb-7 short:px-6 short:pt-20">
        <Details place={place} />
        <Elevation place={place} />
        {!failed && (
          <div className="sm:hidden short:block">
            <DayTrack store={useExplorer} onSeek={setProgress} />
          </div>
        )}
      </section>
    </div>
  );
}
