import { Link } from 'react-router';
import { HOMES, type Home } from '@/data/homes';
import { detailsPath } from '@/data/places';
import { withLightLike } from '@/data/sunHours';

const MOST = 4;

/** Other homes with the sun at the same hours. Left out when none is available. */
export function SimilarHomes({ home }: { home: Home }) {
  const others = withLightLike(home, HOMES).slice(0, MOST);
  if (!others.length) return null;
  return (
    <section aria-labelledby="similar-title">
      <h2 id="similar-title" className="text-[2.25rem] leading-tight font-light tracking-[-0.01em]">
        Available with the same light
      </h2>
      <ul className="mt-8 border-t border-water/25">
        {others.map((other) => (
          <li key={other.id} className="border-b border-water/25">
            <Link to={detailsPath(other.id)} className="grid grid-cols-[4rem_1fr] items-baseline gap-x-4 py-4 hover:bg-white/50 sm:grid-cols-[6rem_1fr_1fr]">
              <span className="text-[1.5rem] leading-none tabular-nums">{other.id}</span>
              <span>Floor {other.floor}</span>
              <span className="col-start-2 sm:col-start-3">
                {other.area} m²{other.terrace > 0 && `, ${other.terrace} m² terrace`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
