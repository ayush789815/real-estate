import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router';
import { roomInView, roomName, tourPath, type Stay } from '@/data/apartments/inside';
import { filesInView, roomsIn, type RoomFileId } from '@/data/apartments/roomFiles';
import { around } from '@/data/apartments/tour';
import { homePath } from '@/data/places';
import { bytesOf } from '@/data/apartments/roomSets';
import { ROOMS, withRooms } from '@/data/rooms';
import { useExperience } from '@/store/experience';
import { useInterior } from '@/store/interior';
import { useRooms } from '@/store/rooms';
import { FADE_MS } from './useJourney';

/** Hides the view while it changes place. Says what it is waiting for, and what to do if that fails. */
export function Cover({ stay }: { stay: Stay | null }) {
  const shown = useInterior((s) => s.shown);
  const covered = useInterior((s) => s.covered);
  const states = useRooms((s) => s.states);
  const stopped = useExperience((s) => s.sceneError !== null);
  const files = stay ? filesInView(stay.plan, roomInView(stay, shown, covered)) : [];
  // Rooms can also go missing later: after the graphics context is lost, for one.
  const missing = shown !== null && stay !== null && files.some((f) => states[f]?.status !== 'ready');
  const visible = !stopped && (covered || missing);

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          className="fixed inset-0 z-20 flex flex-col justify-end bg-water px-5 pb-6 text-white md:px-12 md:pb-12"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: FADE_MS / 1000, ease: 'easeInOut' }}
        >
          {stay && <Waiting stay={stay} files={files} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Waiting({ stay, files }: { stay: Stay; files: RoomFileId[] }) {
  const states = useRooms((s) => s.states);
  const retry = useRooms((s) => s.retry);
  const failed = files.filter((f) => states[f]?.status === 'failed');
  let loaded = 0;
  let total = 0;
  for (const id of files) {
    const bytes = bytesOf(ROOMS.files[id]!);
    const state = states[id];
    total += bytes;
    loaded += state?.status === 'ready' ? bytes : state?.status === 'loading' ? Math.min(state.bytes, bytes) : 0;
  }
  const percent = Math.round((loaded / total) * 100);

  if (failed.length) {
    const names = failed.flatMap((f) => roomsIn(f)).map((id) => stay.plan.rooms.find((r) => r.id === id)!.name.toLowerCase());
    // The tour can go on without this room, as long as the next one has what it needs.
    const { after } = stay.tour ? around(stay.plan, stay.room) : {};
    const skip = after && !filesInView(stay.plan, after.room).some((f) => states[f]?.status === 'failed') ? after.room : null;
    return (
      <div role="alert" className="max-w-[44ch]">
        <p className="text-[1.5rem] leading-snug">Part of the home didn’t load</p>
        <p className="mt-3">
          Missing: {names.length ? names.join(', ') : 'doors and frames'}. Check your connection, then try again.
        </p>
        <p className="mt-5 flex flex-wrap items-center gap-6">
          <button type="button" onClick={() => failed.forEach(retry)} className="cursor-pointer bg-white px-5 py-3 leading-none text-water hover:bg-lamp">
            Try again
          </button>
          {skip && (
            <Link to={withRooms(tourPath(stay.home.id, skip))} replace className="underline underline-offset-4">
              Skip to {roomName({ ...stay, room: skip }).toLowerCase()}
            </Link>
          )}
          <Link to={withRooms(homePath(stay.home.id))} className="underline underline-offset-4">
            Back to the building
          </Link>
        </p>
      </div>
    );
  }
  return (
    // Most changes take a moment; words only appear when there is time to read them.
    <motion.div role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 0.3 }}>
      <p className="text-[1.5rem] leading-snug">{roomName(stay)}</p>
      <p aria-hidden className="mt-2 tabular-nums">{percent < 100 ? `Opening home ${stay.home.id}, ${percent}%` : 'Setting the light'}</p>
      <p aria-hidden className="mt-4 h-[3px] w-40 bg-white/25">
        <span className="block h-full origin-left bg-white transition-transform duration-300" style={{ transform: `scaleX(${percent / 100})` }} />
      </p>
    </motion.div>
  );
}
