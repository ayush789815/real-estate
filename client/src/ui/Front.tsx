import { floorExtent, orielSpan } from '@/data/building';
import type { Home } from '@/data/homes';

const [LEFT, RIGHT] = floorExtent(1);
const percent = (metres: number) => `${((metres / (RIGHT - LEFT)) * 100).toFixed(2)}%`;

/** Where a home is on a drawing of the south front, as wide as the building. */
export const placeOf = (home: Home) => ({ left: percent(home.x0 - LEFT), width: percent(home.x1 - home.x0) });

/** Its bay, where the bay really is. Filled while the home is available. */
export function Bay({ home, className = 'h-3.5' }: { home: Home; className?: string }) {
  const [a, b] = orielSpan(home);
  const width = home.x1 - home.x0;
  return (
    <span
      aria-hidden
      className={`absolute bottom-0 ${className} ${home.status === 'available' ? 'bg-bronze' : 'border border-shuttering'}`}
      style={{ left: `${((a - home.x0) / width) * 100}%`, width: `${((b - a) / width) * 100}%` }}
    />
  );
}

export function BayKey() {
  return (
    <>
      <span aria-hidden className="flex items-center gap-2">
        <span className="h-3.5 w-4 bg-bronze" /> Available
      </span>
      <span aria-hidden className="flex items-center gap-2">
        <span className="h-3.5 w-4 border border-shuttering" /> Sold
      </span>
    </>
  );
}
