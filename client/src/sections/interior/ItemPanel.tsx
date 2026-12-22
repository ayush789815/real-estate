import { useEffect, useRef } from 'react';
import { detailOf, sizeText, type Detail } from '@/data/apartments/details';
import type { Stay } from '@/data/apartments/inside';
import { eyeLevel } from '@/data/homes';
import { closeDetail, useDetails } from '@/store/details';
import { PANEL, PLACE_NAME } from './controls';
import { ROOM_HEADING } from './useJourney';

/** What is open right now, if anything. */
export function useOpenDetail(stay: Stay): Detail | undefined {
  const id = useDetails((s) => s.open);
  return id ? detailOf(stay.plan, id) : undefined;
}

/** About one thing in the home. Takes the place of the room's own panel, so the view keeps its space. */
export function ItemPanel({ stay, detail }: { stay: Stay; detail: Detail }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<Element | null>(null);

  // Keyboard and screen reader users come along to the panel, and go back to where they were.
  useEffect(() => {
    const { activeElement } = document;
    if (activeElement !== heading.current && activeElement !== document.body) opener.current = activeElement;
    heading.current?.focus({ preventScroll: true });
  }, [detail]);
  useEffect(
    () => () => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const back = opener.current instanceof HTMLElement && opener.current.isConnected ? opener.current : document.getElementById(ROOM_HEADING);
      back?.focus({ preventScroll: true });
    },
    [],
  );
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDetail();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const size = sizeText(stay.plan, detail);
  return (
    <section aria-labelledby="item-name" className={`${PANEL} relative w-[min(28rem,100%)] short:w-[min(38rem,100%)]`}>
      <h2 id="item-name" ref={heading} tabIndex={-1} className={`${PLACE_NAME} pr-10`}>
        {detail.name}
      </h2>
      <button type="button" aria-label="Close" title="Close" onClick={closeDetail} className="absolute top-1 right-1 grid size-11 cursor-pointer place-items-center hover:bg-bronze md:top-2 md:right-2">
        <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="m5.5 5.5 11 11m0-11-11 11" />
        </svg>
      </button>
      <p className="mt-2 text-small text-pretty">{detail.text}</p>
      <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-small">
        {size && (
          <>
            <dt className="text-white/75">Size on plan</dt>
            <dd className="tabular-nums">{size}</dd>
          </>
        )}
        {detail.outlook && (
          <>
            <dt className="text-white/75">Outlook</dt>
            <dd>
              {detail.outlook}, <span className="tabular-nums">{eyeLevel(stay.home.floor)}</span> m above the water
            </dd>
          </>
        )}
        {detail.finish && (
          <>
            <dt className="text-white/75">Finish</dt>
            <dd className="text-pretty">
              {detail.finish} <span className="text-lamp">Sample text, not a confirmed specification.</span>
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}
