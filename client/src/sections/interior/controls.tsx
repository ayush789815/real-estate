import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { setTimeOfDay, useInterior, type TimeOfDay } from '@/store/interior';

/** The parts that walking and the tour have in common. */

const TIMES: Record<TimeOfDay, string> = { day: 'Daylight', evening: 'Evening' };
export const BUTTON = 'h-10 cursor-pointer bg-water px-3 text-small sm:h-11 sm:px-4 leading-none text-white hover:bg-bronze aria-pressed:bg-lamp aria-pressed:text-water aria-expanded:bg-lamp aria-expanded:text-water';

/** The panel with the name of the place. */
export const PANEL = 'max-w-full bg-water px-4 py-3 md:px-5 md:py-4 short:px-4 short:py-3';
export const PANEL_LINK = 'inline-block py-1 text-small underline underline-offset-4';
export const PLACE_NAME = 'mt-1 text-[1.625rem] leading-none font-light tracking-[-0.02em] outline-none md:mt-2 md:text-[2.25rem] short:mt-1 short:text-[1.625rem]';

export function TimeButtons() {
  const still = useReducedMotion();
  const time = useInterior((s) => s.time);
  return (
    <div role="group" aria-label="Time of day" className="flex">
      {(Object.keys(TIMES) as TimeOfDay[]).map((t) => (
        <button key={t} type="button" aria-pressed={time === t} onClick={() => setTimeOfDay(t, still)} className={BUTTON}>
          {TIMES[t]}
        </button>
      ))}
    </div>
  );
}

export interface PlaceLink {
  id: string;
  name: ReactNode;
  to: string;
}

/** A button that opens a list of places to go to. Belongs in a row with `relative`, and opens above it. */
export function PlaceList({ label, places, here, replace, onGo }: { label: string; places: readonly PlaceLink[]; here: string; replace?: boolean; onGo?: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const press = (event: PointerEvent) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', press);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', press);
    };
  }, [open]);

  return (
    <div ref={box}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className={BUTTON}>
        {label}
      </button>
      {open && (
        <nav
          id={id}
          aria-label={label}
          className="absolute bottom-full left-0 z-10 mb-2 max-h-[calc(100svh-13rem)] w-[min(26rem,calc(100vw-2.5rem))] overflow-y-auto bg-water p-3 short:max-h-[calc(100svh-9.5rem)] short:w-[min(40rem,calc(100vw-6rem))] short:p-2"
        >
          <ul className="grid grid-cols-2 gap-x-2 short:grid-cols-3">
            {places.map((place) => (
              <li key={place.id}>
                <Link
                  to={place.to}
                  replace={replace}
                  aria-current={place.id === here ? 'page' : undefined}
                  onClick={() => {
                    setOpen(false);
                    onGo?.();
                  }}
                  className="block px-3 py-3 text-small leading-tight short:py-2.5 hover:bg-white/15 aria-[current=page]:bg-lamp aria-[current=page]:text-water"
                >
                  {place.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
