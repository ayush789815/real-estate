import { useEffect, type RefObject } from 'react';
import type { SectionId } from '@/data/sections';
import { useStage } from '@/store/stage';

/** Gives the page's 3D view to a section while it is on screen. */
export function useTurn(id: SectionId, ref: RefObject<Element | null>): void {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { report } = useStage.getState();
    // Drawing starts a little early, so the view is never seen standing still.
    const watch = (what: 'near' | 'middle' | 'top', rootMargin: string) => {
      const observer = new IntersectionObserver(([entry]) => report(id, { [what]: entry.isIntersecting }), { rootMargin });
      observer.observe(element);
      return observer;
    };
    const observers = [watch('near', '10%'), watch('middle', '-50% 0px'), watch('top', '0px 0px -92%')];
    return () => {
      for (const observer of observers) observer.disconnect();
      report(id, { near: false, middle: false, top: false });
    };
  }, [id, ref]);
}
