import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { insidePath, roomName, tourPath, type Stay } from '@/data/apartments/inside';
import { stopNear, tourOf } from '@/data/apartments/tour';
import { homePath } from '@/data/places';
import { withRooms } from '@/data/rooms';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useDetails } from '@/store/details';
import { useInterior } from '@/store/interior';
import { playTour } from '@/store/tour';
import { Tool } from '@/ui/Tool';
import { BUTTON, PANEL, PANEL_LINK, PLACE_NAME, DetailList, PlaceList, TimeButtons } from './controls';
import { FloorPlan } from './FloorPlan';
import { HeldHint } from './HeldHint';
import { ItemPanel, useOpenDetail } from './ItemPanel';
import { MoveStick } from './MoveStick';
import { ROOM_HEADING } from './useJourney';

/** Everything around the view indoors: where you are, where else you can go, the light, and the way out. */
export function InsideControls({ stay }: { stay: Stay }) {
  const navigate = useNavigate();
  const { plan, home } = stay;
  const looked = useInterior((s) => s.looked);
  const walked = useInterior((s) => s.walked);
  const held = useInterior((s) => s.held);
  const opened = useInterior((s) => s.opened);
  const detail = useOpenDetail(stay);
  const touch = useMediaQuery('(pointer: coarse)');
  const [refused, setRefused] = useState(false);
  const mouseLook = useRef<HTMLButtonElement>(null);
  const wasHeld = useRef(false);
  useEffect(() => {
    // Hidden controls lose the keyboard's place, so give it back.
    if (wasHeld.current && !held && !useDetails.getState().open) mouseLook.current?.focus({ preventScroll: true });
    wasHeld.current = held;
  }, [held]);
  const hold = () => {
    setRefused(false);
    useInterior
      .getState()
      .hold?.()
      .catch(() => setRefused(true));
  };
  const hint = refused
    ? 'Your browser kept the pointer. Drag to look around instead.'
    : !looked
      ? 'Drag to look around.'
      : !walked
        ? touch
          ? 'Tap the floor or use the stick to walk.'
          : 'Click the floor or press W A S D to walk.'
        : !opened
          ? touch
            ? 'Tap a white dot to read about it.'
            : 'Click a white dot to read about it.'
          : null;
  const turn = (by: number) => useInterior.setState({ turn: { by } });
  return (
    <>
      {held && <HeldHint />}
      <div inert={held} className={`pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-edge pb-4 text-white transition-opacity duration-300 md:pb-10 short:pb-4 ${held ? 'opacity-0' : ''}`}>
        <div className="[&>*]:pointer-events-auto flex min-w-0 flex-1 flex-col items-start gap-2">
          {/* The hint comes and goes above the rest, so nothing moves under a thumb. Taps go through it, to the floor behind. */}
          {touch && hint && !detail && <p className="pointer-events-none! bg-water px-4 py-2 text-small short:hidden">{hint}</p>}
          {detail ? (
            <>
              <h1 id={ROOM_HEADING} tabIndex={-1} className="sr-only">{roomName(stay)}</h1>
              <ItemPanel stay={stay} detail={detail} />
            </>
          ) : (
            <div className="flex w-full items-end justify-between gap-3 pointer-events-none! [&>*]:pointer-events-auto">
            <div className={`${PANEL} min-w-0`}>
              <p className="flex flex-wrap gap-x-6">
                <Link to={withRooms(homePath(home.id))} className={PANEL_LINK}>
                  Back to the building
                </Link>
                {tourOf(plan).length > 0 && (
                  <Link to={withRooms(tourPath(home.id, stopNear(plan, stay.room).room))} replace onClick={playTour} className={PANEL_LINK}>
                    Guided tour
                  </Link>
                )}
              </p>
              <h1 id={ROOM_HEADING} tabIndex={-1} className={PLACE_NAME}>
                {roomName(stay)}
              </h1>
              <p className="mt-2 text-small short:hidden">
                Home <span className="tabular-nums">{home.id}</span>
                {!touch && hint && `. ${hint}`}
              </p>
            </div>
              {/* Upright phones: under the right thumb, beside the name instead of above it. */}
              {touch && (
                <div className="shrink-0 md:hidden short:hidden">
                  <MoveStick />
                </div>
              )}
            </div>
          )}
          {/* The room list opens above this row, however many lines it takes. */}
          <div className="relative flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="flex">
              <Tool label="Look left" onClick={() => turn(Math.PI / 6)}>
                <path d="M13.5 5 7.5 11l6 6" />
              </Tool>
              <Tool label="Look right" onClick={() => turn(-Math.PI / 6)}>
                <path d="m8.5 5 6 6-6 6" />
              </Tool>
            </div>
            {/* On a phone these need a second row, and the light switch fills it best. */}
            <div className="max-sm:order-1 short:order-none">
              <TimeButtons />
            </div>
            {!touch && (
              <button ref={mouseLook} type="button" onClick={hold} className={BUTTON}>
                Mouse look
              </button>
            )}
            <PlaceList label="Rooms" here={stay.room} places={plan.rooms.map(({ id, name }) => ({ id, name, to: withRooms(insidePath(home.id, id)) }))} />
            <DetailList plan={plan} room={stay.room} />
          </div>
        </div>
        <div className="[&>*]:pointer-events-auto hidden shrink-0 flex-col items-end gap-5 md:flex short:flex">
          {touch && <MoveStick />}
          <div className="short:hidden">
            <FloorPlan stay={stay} onPick={(room) => void navigate(withRooms(insidePath(home.id, room)))} />
          </div>
        </div>
      </div>
      {/* Walking into a room changes its name without moving the keyboard's place. */}
      <p role="status" className="sr-only">{walked ? roomName(stay) : ''}</p>
    </>
  );
}
