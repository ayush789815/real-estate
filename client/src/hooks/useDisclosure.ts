import { useCallback, useEffect, useRef, useState } from 'react';

/** A button that opens something beside it. Escape, a press elsewhere or tabbing out closes it. */
export function useDisclosure<Box extends HTMLElement>() {
  const box = useRef<Box>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Focus may be inside what is about to go.
      if (box.current?.contains(document.activeElement)) button.current?.focus();
      setOpen(false);
    };
    window.addEventListener('keydown', escape);
    window.addEventListener('pointerdown', outside);
    window.addEventListener('focusin', outside);
    return () => {
      window.removeEventListener('keydown', escape);
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('focusin', outside);
    };
  }, [open]);

  return { box, button, open, toggle: useCallback(() => setOpen((o) => !o), []), close: useCallback(() => setOpen(false), []) };
}
