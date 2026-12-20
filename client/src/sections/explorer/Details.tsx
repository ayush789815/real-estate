import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { FIRST_ROOM, insidePath, planOf, tourPath } from '@/data/apartments/inside';
import { stopIn } from '@/data/apartments/tour';
import { BUILDING } from '@/data/building';
import { HOMES, countAvailable, eyeLevel, homesOn, type Home } from '@/data/homes';
import { BUILDING_PATH, floorPath, homePath, type Place } from '@/data/places';
import { ROOMS, SHOW_HOME, canEnter, withRooms } from '@/data/rooms';
import { ENTER_LINK } from '@/sections/interior/useJourney';
import { useExplorer } from '@/store/explorer';
import { playTour } from '@/store/tour';

/** The words for whatever is open: the building, a floor, or a home. */
export function Details({ place }: { place: Place }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const key = place.home?.id ?? place.floor;

  // Following a link inside this panel can remove that link. Keep the reader's place by moving to the new heading.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [key]);

  const title = place.home ? `Home ${place.home.id}` : place.floor ? `Floor ${place.floor}` : 'Choose a home';
  return (
    <div>
      {/* The line stays when it is empty, so the heading never moves. */}
      <p className={`mb-4 text-small beside:block beside:h-8 ${place.floor === null ? 'hidden' : ''}`}>
        {place.floor !== null && (
          <Link to={place.home ? floorPath(place.floor) : BUILDING_PATH} className="inline-block py-1 underline underline-offset-4">
            {place.home ? `Floor ${place.floor}` : 'Whole building'}
          </Link>
        )}
      </p>
      <h1 ref={heading} tabIndex={-1} className="text-[2.75rem] leading-none font-light tracking-[-0.02em] tabular-nums outline-none">
        {title}
      </h1>
      {place.home ? <HomeDetails home={place.home} /> : place.floor ? <FloorDetails floor={place.floor} /> : <Overview />}
    </div>
  );
}

function Overview() {
  return (
    <>
      <p className="mt-4 text-pretty">
        {countAvailable(HOMES)} of {HOMES.length} homes are available. Pick a floor, on the building or in this drawing, to lift off everything
        above it and look inside.
      </p>
      <p className="mt-4 text-small text-shuttering">Availability and room counts are sample data.</p>
    </>
  );
}

const WORDS = ['No', 'One', 'Two', 'Three'];

function FloorDetails({ floor }: { floor: number }) {
  const homes = homesOn(floor);
  const free = countAvailable(homes);
  const setHover = useExplorer((s) => s.setHover);
  return (
    <>
      <p className="mt-4">
        {WORDS[homes.length]} homes, {free === 0 ? 'all sold' : free === homes.length ? 'all available' : `${WORDS[free].toLowerCase()} available`}. Eye level
        is {eyeLevel(floor)} metres above the harbour.
      </p>
      <ul className="mt-5 border-t border-water/25">
        {homes.map((home) => (
          <li key={home.id} className="border-b border-water/25">
            <Link
              to={homePath(home.id)}
              onPointerEnter={(event) => event.pointerType !== 'touch' && setHover({ floor, home: home.id })}
              onPointerLeave={() => setHover(null)}
              className="grid grid-cols-[3.5rem_1fr_auto] items-baseline gap-x-3 py-2.5 hover:bg-white/50"
            >
              <span className="tabular-nums">{home.id}</span>
              <span className="text-small">{home.area} m², {side(home)}</span>
              <Status home={home} />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex gap-6 text-small">
        {floor > 1 && <Link to={floorPath(floor - 1)} className="py-1 underline underline-offset-4">Floor {floor - 1}</Link>}
        {floor < BUILDING.homesFloors && <Link to={floorPath(floor + 1)} className="py-1 underline underline-offset-4">Floor {floor + 1}</Link>}
      </p>
    </>
  );
}

function HomeDetails({ home }: { home: Home }) {
  const others = homesOn(home.floor).filter((h) => h.id !== home.id && h.status === 'available');
  const [main, ...rest] = home.faces;
  return (
    <>
      <p className="mt-4 text-pretty">
        <Status home={home} />
        {home.status === 'sold' && others.length > 0 && (
          <>
            . On this floor,{' '}
            {others.map((other, i) => (
              <span key={other.id}>
                {i > 0 && ' and '}
                <Link to={homePath(other.id)} className="tabular-nums underline underline-offset-4">{other.id}</Link>
              </span>
            ))}{' '}
            {others.length > 1 ? 'are' : 'is'} still available.
          </>
        )}
      </p>
      <dl className="mt-5 border-t border-water/25">
        <Fact name="Size">{home.area} m²</Fact>
        <Fact name="Rooms">{home.bedrooms} bedrooms, {home.bathrooms} bathrooms</Fact>
        <Fact name="Outside">{home.balcony} m² balcony{home.terrace > 0 && `, ${home.terrace} m² terrace`}</Fact>
        <Fact name="Faces">{rest.length ? `${capital(main)} and ${rest.join(' and ')}, glazed corner` : `${capital(main)} over the harbour`}</Fact>
        <Fact name="Eye level">{eyeLevel(home.floor)} m above the water</Fact>
      </dl>
      <WayIn home={home} />
    </>
  );
}

/** The door into the home, or directions to one that can be entered. Nothing while there are no rooms to show. */
function WayIn({ home }: { home: Home }) {
  if (canEnter(home)) {
    return (
      <div className="mt-6">
        <Link id={ENTER_LINK} to={withRooms(insidePath(home.id))} className="block bg-water px-5 py-4 text-center leading-none text-white hover:bg-bronze">
          Explore apartment
        </Link>
        {stopIn(planOf(home)!, FIRST_ROOM) && (
          <Link to={withRooms(tourPath(home.id))} onClick={playTour} className="mt-2 block border border-water px-5 py-4 text-center leading-none hover:bg-water hover:text-white">
            Guided tour
          </Link>
        )}
        {ROOMS.hasTestRooms && <p className="mt-2 text-small text-shuttering">Opens grey test rooms, not the finished interior.</p>}
      </div>
    );
  }
  if (!SHOW_HOME || planOf(home)) return null;
  return (
    <p className="mt-5 text-small text-pretty">
      This home is laid out differently. To look around a home in this building, go to the show home,{' '}
      <Link to={withRooms(homePath(SHOW_HOME))} className="tabular-nums underline underline-offset-4">{SHOW_HOME}</Link>.
    </p>
  );
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);
const side = (home: Home) => (home.faces.length > 1 ? `${home.faces[1]} corner` : 'centre');

function Status({ home }: { home: Home }) {
  return home.status === 'available' ? <span className="font-semibold text-bronze">Available</span> : <span>Sold</span>;
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_1fr] gap-x-3 border-b border-water/25 py-2">
      <dt className="text-small">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
