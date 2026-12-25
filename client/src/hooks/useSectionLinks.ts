import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * Goes to the section an address names, and moves the keyboard's focus along. An
 * address without one goes to the top. Back and Forward are left to the
 * browser, which remembers where the reader was.
 */
export function useSectionLinks(): void {
  const { hash, key } = useLocation();
  const travelled = useNavigationType();

  useEffect(() => {
    // `default` is the address the visit began with.
    if (travelled === 'POP' && (key !== 'default' || !hash)) return;
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    const section = document.getElementById(hash.slice(1));
    section?.scrollIntoView({ behavior: 'instant', block: 'start' });
    section?.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus({ preventScroll: true });
  }, [hash, key, travelled]);
}
