import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { detailsIn } from '@/data/apartments/details';
import type { ApartmentPlan } from '@/data/apartments/plan';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { openDetail, useDetails } from '@/store/details';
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

/** A button that opens a list. Belongs in a row with `relative`, and opens above it. `children` gets a way to close it, with the keyboard's place back on the button. */
function ListButton({ label, children }: { label: string; children: (close: (back?: boolean) => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = (back = false) => {
    setOpen(false);
    if (back) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // One Escape closes one thing.
      event.stopImmediatePropagation();
      setOpen(false);
      button.current?.focus();
    };
    const press = (event: PointerEvent) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener('keydown', key, { capture: true });
    window.addEventListener('pointerdown', press);
    return () => {
      window.removeEventListener('keydown', key, { capture: true });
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
          <ul className="grid grid-cols-2 gap-x-2 short:grid-cols-3">{children(close)}</ul>
        </nav>
      )}
    </div>
  );
}

const ENTRY = 'block w-full cursor-pointer px-3 py-3 text-left text-small leading-tight short:py-2.5 hover:bg-white/15 aria-[current]:bg-lamp aria-[current]:text-water';

export interface PlaceLink {
  id: string;
  name: ReactNode;
  to: string;
}

/** Places to go to. */
export function PlaceList({ label, places, here, replace, onGo }: { label: string; places: readonly PlaceLink[]; here: string; replace?: boolean; onGo?: () => void }) {
  return (
    <ListButton label={label}>
      {(close) =>
        places.map((place) => (
          <li key={place.id}>
            <Link
              to={place.to}
              replace={replace}
              aria-current={place.id === here ? 'page' : undefined}
              onClick={() => {
                close();
                onGo?.();
              }}
              className={ENTRY}
            >
              {place.name}
            </Link>
          </li>
        ))
      }
    </ListButton>
  );
}

/** Everything in this room that can be opened, for people who don't use the markers. */
export function DetailList({ plan, room }: { plan: ApartmentPlan; room: string }) {
  const open = useDetails((s) => s.open);
  const details = detailsIn(plan, room);
  if (!details.length) return null;
  return (
    <ListButton label="Details">
      {(close) =>
        details.map(({ id, name }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={id === open || undefined}
              onClick={() => {
                close(true);
                openDetail(id);
              }}
              className={ENTRY}
            >
              {name}
            </button>
          </li>
        ))
      }
    </ListButton>
  );
}
