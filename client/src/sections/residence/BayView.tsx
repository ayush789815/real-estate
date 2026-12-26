import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { eyeLevel, type Home } from '@/data/homes';
import { turnInBay } from '@/store/bayLook';
import { useExperience } from '@/store/experience';
import { useExplorer } from '@/store/explorer';
import { SceneBoundary } from '@/three/core/SceneBoundary';
import { DayTrack } from '@/ui/DayTrack';
import { SceneFallback } from '@/ui/SceneFallback';
import { ScenePaused } from '@/ui/ScenePaused';
import { Tool } from '@/ui/Tool';

const BayScene = lazy(() => import('@/three/scenes/BayScene'));

const SCRIM = [
  'linear-gradient(to top, rgb(12 32 40 / 0.82), rgb(12 32 40 / 0.5) 9rem, transparent 20rem)',
  'linear-gradient(to bottom, rgb(12 32 40 / 0.4), transparent 8rem)',
].join(', ');

/** The page begins where someone would stand: in the bay, looking out. */
export function BayView({ home }: { home: Home }) {
  const section = useRef<HTMLElement>(null);
  const [near, setNear] = useState(true);
  const loading = useExperience((s) => !s.sceneReady);
  const setSceneError = useExperience((s) => s.setSceneError);
  const failed = useExperience((s) => s.sceneError === 'download' || s.sceneError === 'unsupported');
  const setProgress = useExplorer((s) => s.setProgress);

  // Nothing is drawn once the view has been scrolled away.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '10%' });
    observer.observe(section.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={section} aria-labelledby="home-title" className="relative h-[82svh] min-h-[24rem] overflow-hidden bg-water text-white short:h-svh short:min-h-0">
      <div className="absolute inset-0 isolate">
        <SceneBoundary fallback={<SceneFallback />} onError={() => setSceneError('download')}>
          <Suspense fallback={null}>
            <BayScene home={home} active={near || loading} fallback={<SceneFallback />} />
          </Suspense>
        </SceneBoundary>
      </div>
      <ScenePaused />
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: SCRIM }} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 grid gap-y-5 px-edge pb-6 md:pb-10 side:grid-cols-[minmax(0,1fr)_15rem] side:items-end side:gap-x-8 lg:side:grid-cols-[minmax(0,1fr)_20rem] short:pb-5">
        <div>
          {!failed && (
            <div className="pointer-events-auto mb-5 flex w-max">
              <Tool label="Look left" onClick={() => turnInBay(0.25)}>
                <path d="M13.5 5 7.5 11l6 6" />
              </Tool>
              <Tool label="Look right" onClick={() => turnInBay(-0.25)}>
                <path d="m8.5 5 6 6-6 6" />
              </Tool>
            </div>
          )}
          <h1 id="home-title" className="text-chapter font-light tracking-[-0.02em] tabular-nums">
            Home {home.id}
          </h1>
          <p className="mt-2">The view from its bay, {eyeLevel(home.floor)} metres above the water</p>
        </div>
        {!failed && <DayTrack store={useExplorer} onSeek={setProgress} />}
      </div>
      <p className="sr-only">
        A live 3D view south over the harbour, from inside the bay of this home. It can be turned with the buttons, and the time of day with the slider.
      </p>
    </section>
  );
}
