import { Link } from 'react-router';
import { insidePath, planOf, tourPath } from '@/data/apartments/inside';
import { findHome } from '@/data/homes';
import { ROOMS, ROOMS_STATUS, SHOW_HOME, withRooms } from '@/data/rooms';
import { Drawing } from '@/sections/residence/PlanDrawing';
import { playTour } from '@/store/tour';

const show = SHOW_HOME ? findHome(SHOW_HOME) : undefined;
const plan = show && planOf(show);

/** The way into the show home. Only on the page once there are rooms to go into; see data/sections.ts. */
export function Inside() {
  if (!show || !plan) return null;
  return (
    <section id="inside" aria-labelledby="inside-title" className="pointer-events-auto relative bg-overcast px-edge py-24 md:py-36 short:py-16 [&_:focus-visible]:outline-water">
      <div className="grid gap-x-16 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div>
          <h2 id="inside-title" tabIndex={-1} className="text-chapter font-light tracking-[-0.02em] text-balance outline-none">
            Walk through home {show.id}
          </h2>
          <p className="mt-5 max-w-[46ch] text-pretty">Go from room to room by yourself, or let the tour take you. Change the light from day to evening, and open what you want to know more about.</p>
        </div>
        <div className="mt-8 lg:mt-3">
          <Link to={withRooms(insidePath(show.id))} className="block bg-water px-5 py-4 text-center leading-none text-white hover:bg-bronze">
            Explore apartment
          </Link>
          <Link to={withRooms(tourPath(show.id))} onClick={playTour} className="mt-2 block border border-water px-5 py-4 text-center leading-none hover:bg-water hover:text-white">
            Guided tour
          </Link>
          {ROOMS_STATUS !== 'approved' && (
            <p className="mt-2 text-small text-shuttering">
              {ROOMS.hasTestRooms ? 'Opens grey test rooms, not the finished interior.' : 'Opens draft rooms that may still change.'}
            </p>
          )}
        </div>
      </div>
      <h3 className="mt-20 text-[1.875rem] leading-tight font-light md:mt-28">Its floor plan</h3>
      <Drawing plan={plan} />
    </section>
  );
}
