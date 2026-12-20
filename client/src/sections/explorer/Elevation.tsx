import { Link } from 'react-router';
import { floorExtent, orielSpan } from '@/data/building';
import { FLOORS, countAvailable, homesOn, type Home } from '@/data/homes';
import { floorPath, homePath, type Place } from '@/data/places';
import { useExplorer } from '@/store/explorer';

const [LEFT, RIGHT] = floorExtent(1);
const percent = (metres: number) => `${((metres / (RIGHT - LEFT)) * 100).toFixed(2)}%`;
const DESCENDING = [...FLOORS].reverse();

/**
 * The south front, drawn from the same dimensions as the model: every home in
 * its place, with its bay where the bay really is. Filled bays are available.
 * Closed floors are links to the floor; on the open floor each home is a link.
 */
export function Elevation({ place }: { place: Place }) {
  return (
    <nav aria-label="Floors" className="mt-auto">
      <ol className="border-b-2 border-water">
        {DESCENDING.map((floor) => (
          <li key={floor}>{floor === place.floor ? <OpenFloor floor={floor} chosen={place.home?.id} /> : <ClosedFloor floor={floor} />}</li>
        ))}
      </ol>
      <div className="mt-3 flex gap-6 text-small">
        <span aria-hidden className="flex items-center gap-2">
          <span className="h-3.5 w-4 bg-bronze" /> Available
        </span>
        <span aria-hidden className="flex items-center gap-2">
          <span className="h-3.5 w-4 border border-shuttering" /> Sold
        </span>
        <span className="ml-auto text-shuttering">Sample data</span>
      </div>
    </nav>
  );
}

function ClosedFloor({ floor }: { floor: number }) {
  const homes = homesOn(floor);
  const pointed = useExplorer((s) => s.hover?.floor === floor);
  const setHover = useExplorer((s) => s.setHover);
  return (
    <Link
      to={floorPath(floor)}
      aria-label={`Floor ${floor}, ${countAvailable(homes)} of ${homes.length} homes available`}
      onPointerEnter={(event) => event.pointerType !== 'touch' && setHover({ floor, home: null })}
      onPointerLeave={() => setHover(null)}
      onFocus={() => setHover({ floor, home: null })}
      onBlur={() => setHover(null)}
      className="grid grid-cols-[1.9rem_1fr] items-center"
    >
      <span className={`text-small leading-none tabular-nums ${pointed ? 'font-bold' : ''}`}>{floor}</span>
      <span className="relative block h-7 beside:h-6">
        {homes.map((home) => (
          <span key={home.id} className={`absolute inset-y-0 border-t-2 border-water ${pointed ? 'bg-lamp' : 'bg-white/45'}`} style={place(home)}>
            <Bay home={home} />
          </span>
        ))}
      </span>
    </Link>
  );
}

function OpenFloor({ floor, chosen }: { floor: number; chosen?: string }) {
  const setHover = useExplorer((s) => s.setHover);
  const pointed = useExplorer((s) => s.hover?.home);
  return (
    // The gap above is the one the 3D model shows: the floors above have been lifted off.
    <div className="grid grid-cols-[1.9rem_1fr] items-center pt-3">
      <Link to={floorPath(floor)} aria-label={`Floor ${floor}, open`} aria-current={chosen ? undefined : 'page'} className="py-3 text-small leading-none font-bold tabular-nums">
        {floor}
      </Link>
      <div className="relative h-12">
        {homesOn(floor).map((home) => (
          <Link
            key={home.id}
            to={homePath(home.id)}
            aria-current={home.id === chosen ? 'page' : undefined}
            aria-label={`Home ${home.id}, ${home.status}`}
            onPointerEnter={(event) => event.pointerType !== 'touch' && setHover({ floor, home: home.id })}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover({ floor, home: home.id })}
            onBlur={() => setHover(null)}
            className={`absolute inset-y-0 border-x border-t-2 border-x-overcast border-t-water ${
              home.id === chosen ? 'bg-lamp' : pointed === home.id ? 'bg-white' : 'bg-white/70'
            }`}
            style={place(home)}
          >
            <span className="block pt-1.5 text-center text-small leading-none tabular-nums">{home.id}</span>
            <Bay home={home} />
          </Link>
        ))}
      </div>
    </div>
  );
}

const place = (home: Home) => ({ left: percent(home.x0 - LEFT), width: percent(home.x1 - home.x0) });

function Bay({ home }: { home: Home }) {
  const [a, b] = orielSpan(home);
  const width = home.x1 - home.x0;
  return (
    <span
      aria-hidden
      className={`absolute bottom-0 h-3.5 ${home.status === 'available' ? 'bg-bronze' : 'border border-shuttering'}`}
      style={{ left: `${((a - home.x0) / width) * 100}%`, width: `${((b - a) / width) * 100}%` }}
    />
  );
}
