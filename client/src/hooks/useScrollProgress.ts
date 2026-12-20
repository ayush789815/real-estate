import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, type RefObject } from 'react';

gsap.registerPlugin(ScrollTrigger);

/** Reports how far the page has scrolled through a tall element, 0 at its top and 1 when its end arrives. */
export function useScrollProgress(ref: RefObject<HTMLElement | null>, onProgress: (progress: number) => void): void {
  useEffect(() => {
    const trigger = ScrollTrigger.create({
      trigger: ref.current,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => onProgress(self.progress),
      onRefresh: (self) => onProgress(self.progress),
    });
    return () => trigger.kill();
  }, [ref, onProgress]);
}
