import { Link } from 'react-router';
import { FLOORS, countAvailable, homesOn } from '@/data/homes';
import { floorPath, homePath, type Place } from '@/data/places';
import { useExplorer } from '@/store/explorer';
import { Bay, BayKey, placeOf } from '@/ui/Front';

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
        <BayKey />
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
          <span key={home.id} className={`absolute inset-y-0 border-t-2 border-water ${pointed ? 'bg-lamp' : 'bg-white/45'}`} style={placeOf(home)}>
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
            style={placeOf(home)}
          >
            <span className="block pt-1.5 text-center text-small leading-none tabular-nums">{home.id}</span>
            <Bay home={home} />
          </Link>
        ))}
      </div>
    </div>
  );
}
