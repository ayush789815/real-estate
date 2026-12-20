import { useEffect, useState, type RefObject } from 'react';

/** True while any part of the element is near the viewport. */
export function useInView(ref: RefObject<Element | null>, rootMargin = '10%'): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, rootMargin]);
  return inView;
}
