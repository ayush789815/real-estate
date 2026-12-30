import { useRef } from 'react';
import { SHARED_LENGTHS, SHARED_PLACES } from '@/data/buildingTour';
import { Passage } from '@/sections/stage/Passage';
import { useLiveSection } from '@/sections/stage/useLiveSection';

/** The ground floor and the quay from the water, as the lamps come on. */
export function SharedPlaces() {
  const section = useRef<HTMLElement>(null);
  useLiveSection('shared', section);
  return (
    <section ref={section} id="shared" aria-labelledby="shared-title" className="relative">
      <Passage length={SHARED_LENGTHS[0]}>
        <h2 id="shared-title" tabIndex={-1} className="text-chapter font-light tracking-[-0.02em] text-balance outline-none short:text-[1.75rem]">
          Shared places
        </h2>
        <dl className="mt-5 space-y-3 short:mt-2 short:space-y-1.5 short:text-small">
          {SHARED_PLACES.map(({ name, text }) => (
            <div key={name}>
              {/* With little height, name and words share their lines. */}
              <dt className="font-semibold short:inline short:after:content-['._']">{name}</dt>
              <dd className="text-pretty short:inline">{text}</dd>
            </div>
          ))}
        </dl>
      </Passage>
    </section>
  );
}
