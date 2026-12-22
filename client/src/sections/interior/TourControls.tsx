import { Link, useNavigate } from 'react-router';
import { insidePath, roomName, tourPath, type Stay } from '@/data/apartments/inside';
import { around, stopIn, tourOf } from '@/data/apartments/tour';
import { homePath } from '@/data/places';
import { withRooms } from '@/data/rooms';
import { useReducedMotion } from '@/hooks/useMediaQuery';
import { useInterior } from '@/store/interior';
import { pauseTour, playTour, useTour } from '@/store/tour';
import { Tool } from '@/ui/Tool';
import { BUTTON, PANEL, PANEL_LINK, PLACE_NAME, DetailList, PlaceList, TimeButtons } from './controls';
import { FloorPlan } from './FloorPlan';
import { ItemPanel, useOpenDetail } from './ItemPanel';
import { ROOM_HEADING } from './useJourney';

/** The guided tour's words and buttons. `stay` is the stop in the address. */
export function TourControls({ stay }: { stay: Stay }) {
  const navigate = useNavigate();
  const still = useReducedMotion();
  const { playing, stepping, to, waiting, finished } = useTour();
  const shown = useInterior((s) => s.shown);
  const detail = useOpenDetail(stay);
  const { plan, home } = stay;
  const here = shown?.tour ? shown.room : stay.room;

  const stops = tourOf(plan);
  const { before, after } = around(plan, stay.room);
  const stop = stopIn(plan, to ?? stay.room)!;
  const number = stops.indexOf(stop) + 1;
  const name = roomName({ ...stay, room: stop.room });
  const going = playing || (stepping && to !== null);

  const cutTo = (room: string) => {
    useTour.setState({ stepping: true, finished: false });
    void navigate(withRooms(tourPath(home.id, room)), { replace: true });
  };
  const next = () => {
    // Already on the way, so get there at once. Otherwise set off, unless the way is better skipped.
    if (to) cutTo(to);
    else if (after && (still || after.dissolve)) cutTo(after.room);
    else if (after) useTour.setState({ to: after.room, stepping: true });
  };
  const previous = () => {
    if (to) {
      useTour.setState({ to: null, stepping: true });
      useInterior.setState((s) => ({ recalls: s.recalls + 1 }));
    } else if (before) cutTo(before.room);
  };
  const play = () => {
    if (going) pauseTour();
    else if (finished) {
      playTour();
      void navigate(withRooms(tourPath(home.id, stops[0].room)), { replace: true });
    } else useTour.setState({ playing: true });
  };

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-5 pb-4 text-white md:px-12 md:pb-10 short:pb-4">
        <div className="[&>*]:pointer-events-auto flex min-w-0 flex-col items-start gap-2">
          {detail ? (
            <>
              <h1 id={ROOM_HEADING} tabIndex={-1} className="sr-only">{name}</h1>
              <ItemPanel stay={stay} detail={detail} />
            </>
          ) : (
            <div className={PANEL}>
              {/* One line where the window is low. */}
              <div className="short:flex short:flex-row-reverse short:items-baseline short:justify-end short:gap-x-6">
                <p className="flex flex-wrap gap-x-6">
                  <Link to={withRooms(homePath(home.id))} className={PANEL_LINK}>
                    Back to the building
                  </Link>
                  <Link to={withRooms(insidePath(home.id, here))} replace className={PANEL_LINK}>
                    Explore from here
                  </Link>
                </p>
                <h1 id={ROOM_HEADING} tabIndex={-1} className={PLACE_NAME}>
                  {name}
                </h1>
              </div>
              {/* Words only once there is something to look at, which also keeps the view clear on the way. */}
              {to ? (
                <p className="mt-2 text-small short:mt-1">{waiting ? 'Loading the next room' : 'On the way'}</p>
              ) : (
                <p className="mt-2 short:mt-1 max-w-[46ch] text-small text-pretty short:max-w-[64ch]">{stop.text}</p>
              )}
            </div>
          )}
          <div className="relative flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="flex">
              <Tool label="Previous stop" onClick={previous} off={!to && !before}>
                <path d="M14.5 5.5 8 11l6.5 5.5zM6.5 5.5v11" />
              </Tool>
              {!still && (
                <Tool label={going ? 'Pause' : finished ? 'Play again' : 'Play'} onClick={play}>
                  <path d={going ? 'M7.5 5.5v11M14.5 5.5v11' : 'M7.5 5 16 11l-8.5 6z'} />
                </Tool>
              )}
              <Tool label="Next stop" onClick={next} off={!to && !after}>
                <path d="M7.5 5.5 14 11l-6.5 5.5zM15.5 5.5v11" />
              </Tool>
            </div>
            <p className={`${BUTTON} pointer-events-none flex items-center tabular-nums`}>
              {number} of {stops.length}
            </p>
            <PlaceList
              label="Stops"
              here={stop.room}
              replace
              onGo={() => useTour.setState({ stepping: true, finished: false })}
              places={stops.map((s, i) => ({ id: s.room, name: `${i + 1}. ${roomName({ ...stay, room: s.room })}`, to: withRooms(tourPath(home.id, s.room)) }))}
            />
            <DetailList plan={plan} room={here} />
            <div className="hidden sm:block">
              <TimeButtons />
            </div>
          </div>
        </div>
        <div className="pointer-events-auto hidden md:block short:hidden">
          <FloorPlan stay={{ ...stay, room: here }} open={(room) => stopIn(plan, room) !== undefined} onPick={cutTo} />
        </div>
      </div>
      <p role="status" className="sr-only">
        {to ? '' : `${name}. ${stop.text}`}
      </p>
    </>
  );
}
