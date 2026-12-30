import { useRef } from 'react';
import { Link } from 'react-router';
import { FEATURED, LIGHT_LENGTHS, type Featured } from '@/data/featured';
import { detailsPath } from '@/data/places';
import { Passage } from '@/sections/stage/Passage';
import { useLiveSection } from '@/sections/stage/useLiveSection';
import { DayLine } from '@/ui/DayLine';
import { formatHour } from '@/ui/DayTrack';

/**
 * Three homes, each at its best hour. The words scroll past while the view
 * behind them travels to the home they are about; see data/featured.ts.
 */
export function ByLight() {
  const section = useRef<HTMLElement>(null);
  useLiveSection('light', section);
  return (
    <section ref={section} id="light" aria-labelledby="light-title" className="relative">
      <Passage length={LIGHT_LENGTHS[0]}>
        <h2 id="light-title" tabIndex={-1} className="text-chapter font-light tracking-[-0.02em] text-balance outline-none">
          Choose a home by its light
        </h2>
        <p className="mt-4 text-pretty">
          Every home faces south over the harbour. Those on the corners also have the sun from one side, in the morning or in the evening.
        </p>
      </Passage>
      {FEATURED.map((featured, i) => (
        <Passage key={featured.home.id} length={LIGHT_LENGTHS[i + 1]}>
          <Words featured={featured} />
        </Passage>
      ))}
    </section>
  );
}

function Words({ featured: { home, hour, title, text } }: { featured: Featured }) {
  return (
    <>
      <div className="flex items-end gap-5 short:hidden">
        <p className="w-[4.2rem] shrink-0 text-[1.75rem] leading-none tabular-nums">{formatHour(hour)}</p>
        <div className="min-w-0 flex-1">
          <DayLine hour={hour} />
        </div>
      </div>
      <h3 className="mt-6 text-[1.875rem] leading-tight font-light text-balance short:mt-0 short:text-[1.5rem]">{title}</h3>
      <p className="mt-3 text-pretty">{text}</p>
      <p className="mt-3 text-small short:hidden">
        {home.area} m², {home.bedrooms} bedrooms, {home.bathrooms} bathrooms. {home.status === 'available' ? 'Available' : 'Sold'}.
      </p>
      <Link to={detailsPath(home.id)} className="mt-6 block bg-water px-5 py-4 text-center leading-none text-white hover:bg-bronze short:mt-4 short:py-3">
        See home {home.id}
      </Link>
    </>
  );
}
