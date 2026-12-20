import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { insidePath, roomName, type Stay } from '@/data/apartments/inside';
import { homePath } from '@/data/places';
import { withRooms } from '@/data/rooms';
import { useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery';
import { setTimeOfDay, useInterior, type TimeOfDay } from '@/store/interior';
import { Tool } from '@/ui/Tool';
import { FloorPlan } from './FloorPlan';
import { HeldHint } from './HeldHint';
import { MoveStick } from './MoveStick';
import { ROOM_HEADING } from './useJourney';

const TIMES: Record<TimeOfDay, string> = { day: 'Daylight', evening: 'Evening' };
const BUTTON = 'h-10 cursor-pointer bg-water px-3 text-small sm:h-11 sm:px-4 leading-none text-white hover:bg-bronze aria-pressed:bg-lamp aria-pressed:text-water aria-expanded:bg-lamp aria-expanded:text-water';

/** Everything around the view indoors: where you are, where else you can go, the light, and the way out. */
export function InsideControls({ stay }: { stay: Stay }) {
  const still = useReducedMotion();
  const time = useInterior((s) => s.time);
  const looked = useInterior((s) => s.looked);
  const walked = useInterior((s) => s.walked);
  const held = useInterior((s) => s.held);
  const touch = useMediaQuery('(pointer: coarse)');
  const [refused, setRefused] = useState(false);
  const mouseLook = useRef<HTMLButtonElement>(null);
  const wasHeld = useRef(false);
  useEffect(() => {
    // Hidden controls lose the keyboard's place, so give it back.
    if (wasHeld.current && !held) mouseLook.current?.focus({ preventScroll: true });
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
        : null;
  const turn = (by: number) => useInterior.setState({ turn: { by } });
  return (
    <>
      {held && <HeldHint />}
      <div inert={held} className={`pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-5 pb-4 text-white transition-opacity duration-300 md:px-12 md:pb-10 short:pb-4 ${held ? 'opacity-0' : ''}`}>
        <div className="[&>*]:pointer-events-auto flex min-w-0 flex-col items-start gap-2">
          {/* The hint comes and goes above the stick, so the stick never moves under a thumb. */}
          {touch && hint && <p className="mb-1 bg-water px-4 py-2 text-small short:hidden">{hint}</p>}
          {touch && (
            <div className="mb-2 short:hidden">
              <MoveStick />
            </div>
          )}
          <div className="max-w-full bg-water px-4 py-3 md:px-5 md:py-4 short:px-4 short:py-3">
            <Link to={withRooms(homePath(stay.home.id))} className="inline-block py-1 text-small underline underline-offset-4">
              Back to the building
            </Link>
            <h1 id={ROOM_HEADING} tabIndex={-1} className="mt-1 text-[1.625rem] leading-none font-light tracking-[-0.02em] outline-none md:mt-2 md:text-[2.25rem] short:mt-1 short:text-[1.625rem]">
              {roomName(stay)}
            </h1>
            <p className="mt-2 text-small short:hidden">
              Home <span className="tabular-nums">{stay.home.id}</span>
              {!touch && hint && `. ${hint}`}
            </p>
          </div>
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
            <div role="group" aria-label="Time of day" className="flex">
              {(Object.keys(TIMES) as TimeOfDay[]).map((t) => (
                <button key={t} type="button" aria-pressed={time === t} onClick={() => setTimeOfDay(t, still)} className={BUTTON}>
                  {TIMES[t]}
                </button>
              ))}
            </div>
            {!touch && (
              <button ref={mouseLook} type="button" onClick={hold} className={BUTTON}>
                Mouse look
              </button>
            )}
            <RoomList stay={stay} />
          </div>
        </div>
        {touch && (
          <div className="pointer-events-auto hidden short:block">
            <MoveStick />
          </div>
        )}
        <div className="pointer-events-auto hidden md:block short:hidden">
          <FloorPlan stay={stay} />
        </div>
      </div>
      {/* Walking into a room changes its name without moving the keyboard's place. */}
      <p role="status" className="sr-only">{walked ? roomName(stay) : ''}</p>
    </>
  );
}

function RoomList({ stay }: { stay: Stay }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const press = (event: PointerEvent) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', press);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', press);
    };
  }, [open]);

  return (
    <div ref={box}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className={BUTTON}>
        Rooms
      </button>
      {open && (
        <nav
          id={id}
          aria-label="Rooms"
          className="absolute bottom-full left-0 mb-2 max-h-[calc(100svh-13rem)] w-[min(26rem,calc(100vw-2.5rem))] overflow-y-auto bg-water p-3 short:max-h-[calc(100svh-9.5rem)] short:w-[min(40rem,calc(100vw-6rem))] short:p-2"
        >
          <ul className="grid grid-cols-2 gap-x-2 short:grid-cols-3">
            {stay.plan.rooms.map((room) => (
              <li key={room.id}>
                <Link
                  to={withRooms(insidePath(stay.home.id, room.id))}
                  aria-current={room.id === stay.room ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                  className="block px-3 py-3 text-small leading-tight short:py-2.5 hover:bg-white/15 aria-[current=page]:bg-lamp aria-[current=page]:text-water"
                >
                  {room.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
