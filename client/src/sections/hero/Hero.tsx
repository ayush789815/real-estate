import { useCallback, useRef } from 'react';
import { useScrollProgress } from '@/hooks/useScrollProgress';
import { useTurn } from '@/sections/stage/useTurn';
import { useHeroTimeline } from '@/store/heroTimeline';
import { DayTrack } from '@/ui/DayTrack';
import { DEVELOPMENT } from '@/data/hero';
import { HeroCopy } from './HeroCopy';

/** Shade only where words sit: bottom left for the copy, bottom right for the clock. */
const SCRIM = [
  'radial-gradient(82% 74% at 0% 100%, rgb(12 32 40 / 0.84), rgb(12 32 40 / 0.68) 40%, rgb(12 32 40 / 0.42) 62%, rgb(12 32 40 / 0.16) 82%, transparent)',
  'radial-gradient(42% 46% at 100% 100%, rgb(12 32 40 / 0.66), rgb(12 32 40 / 0.3) 50%, transparent)',
].join(', ');

/** The words and the clock over the page's 3D view; scrolling moves the sun and the camera. */
export function Hero() {
  const section = useRef<HTMLElement>(null);
  useTurn('hero', section);
  const setProgress = useHeroTimeline((s) => s.setProgress);
  useScrollProgress(section, setProgress);

  const scrollTo = useCallback((progress: number) => {
    const element = section.current;
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + progress * (element.offsetHeight - window.innerHeight), behavior: 'instant' });
  }, []);

  return (
    <section ref={section} className="relative h-[560svh]" aria-labelledby="hero-title">
      <div className="sticky top-0 h-svh text-white">
        {/* As tall as the view behind it, which on phones reaches under the browser's bar. */}
        <div aria-hidden className="absolute inset-x-0 top-0 h-lvh">
          <div className="absolute inset-0" style={{ background: SCRIM }} />
          <div className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-[#0c2028]/85 via-[#0c2028]/50 to-transparent side:hidden" />
        </div>
        {/* One grid for words and clock, so neither can ever land on the other. */}
        <div className="absolute inset-x-0 bottom-0 grid gap-y-7 px-edge pb-6 md:pb-12 side:grid-cols-[minmax(0,1fr)_15rem] side:items-end side:gap-x-8 side:lg:grid-cols-[minmax(0,1fr)_20rem] short:pb-5">
          <HeroCopy />
          <DayTrack store={useHeroTimeline} onSeek={scrollTo} />
        </div>
        <p className="sr-only">{DEVELOPMENT.sceneDescription}</p>
      </div>
    </section>
  );
}
