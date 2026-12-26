import type { Home } from '@/data/homes';
import { SEASONS, sunOn } from '@/data/sunHours';
import { DayLine } from '@/ui/DayLine';
import { formatHour } from '@/ui/DayTrack';

const SIDES = { south: 'South, front', east: 'East side', west: 'West side' } as const;

export function SunHours({ home }: { home: Home }) {
  return (
    <section aria-labelledby="sun-title">
      <h2 id="sun-title" className="text-[2.25rem] leading-tight font-light tracking-[-0.01em]">
        Its sun through the year
      </h2>
      <p className="mt-3 max-w-[60ch] text-pretty">When the sun shines straight at each side of this home.</p>
      <ul className="mt-10 grid gap-x-12 gap-y-12 md:grid-cols-3">
        {SEASONS.map(({ id, name, declination }) => {
          const spans = home.faces.map((side) => sunOn(side, declination));
          return (
            <li key={id}>
              <DayLine declination={declination} spans={spans} />
              <h3 className="mt-5">{name}</h3>
              <dl className="mt-2 text-small tabular-nums">
                {home.faces.map((side, i) => (
                  <div key={side} className="flex justify-between gap-4 border-t border-water/25 py-1.5">
                    <dt>{SIDES[side]}</dt>
                    <dd>
                      {formatHour(spans[i][0])} to {formatHour(spans[i][1])}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
      <p className="mt-8 max-w-[68ch] text-small text-pretty text-shuttering">
        Worked out from the sun’s path at 44° north and the way each side faces. Shade from balconies, hills and other buildings is left out. Times go by the sun, so noon is when it is highest.
      </p>
    </section>
  );
}
