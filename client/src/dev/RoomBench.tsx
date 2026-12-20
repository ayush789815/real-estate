import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PerspectiveCamera, type WebGLInfo } from 'three';
import { create } from 'zustand';
import { CORNER_BAY as PLAN } from '@/data/apartments/cornerBay';
import { roomsIn, type RoomFileId } from '@/data/apartments/roomFiles';
import { floorY } from '@/data/building';
import { roomsFor } from '@/data/rooms';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useExperience } from '@/store/experience';
import { DAY, hourAt } from '@/store/heroTimeline';
import { useRooms } from '@/store/rooms';
import { SceneCanvas } from '@/three/core/SceneCanvas';
import { Daylight } from '@/three/daylight/Daylight';
import { Grade } from '@/three/effects/Grade';
import type { RoomParts } from '@/three/interior/rooms/readRoom';
import { Rooms } from '@/three/interior/rooms/Rooms';
import { DayTrack } from '@/ui/DayTrack';
import { SceneFallback } from '@/ui/SceneFallback';
import { ScenePaused } from '@/ui/ScenePaused';

/**
 * A private page for judging room files: /dev/rooms?rooms=test or ?rooms=draft.
 * It is left out of the build that visitors get.
 */

const CHOICE = roomsFor(new URLSearchParams(window.location.search).get('rooms') ?? 'draft');
const useDay = create(() => ({ progress: 0.35 }));
const hour = () => hourAt(useDay.getState().progress);
const HOURS = [DAY.start, DAY.end] as const;
const FLOOR = floorY(Number(PLAN.modelledIn.slice(0, 2)));
const EYE = FLOOR + 1.6;
const FOCUS: [number, number, number] = [11, EYE, 0];

const KIND = { placeholder: 'Test', draft: 'Draft', approved: 'Approved' };

interface Counts {
  geometries: number;
  textures: number;
  programs: number;
  calls: number;
  triangles: number;
}

export default function RoomBench() {
  usePageTitle('Room files, Oriel');
  const [inside, setInside] = useState(true);
  const [room, setRoom] = useState('Foyer');
  const [nearby, setNearby] = useState(false);
  const [found, setFound] = useState<Partial<Record<RoomFileId, RoomParts>>>({});
  const [counts, setCounts] = useState<Counts | null>(null);
  const states = useRooms((s) => s.states);
  const retry = useRooms((s) => s.retry);
  const paused = useExperience((s) => s.sceneError === 'paused');

  const onRoom = useCallback((file: RoomFileId, parts: RoomParts | null) => {
    setFound((before) => ({ ...before, [file]: parts ?? undefined }));
  }, []);
  const files = Object.entries(CHOICE.files) as [RoomFileId, NonNullable<(typeof CHOICE.files)[RoomFileId]>][];

  return (
    <main className="flex h-svh flex-col bg-overcast lg:flex-row">
      <section className="relative min-h-0 flex-1" aria-label="Rooms">
        <SceneCanvas active fallback={<SceneFallback />}>
          <StandIn room={room} />
          <Daylight hour={hour} range={HOURS} focus={FOCUS} radius={14} />
          {inside && <Rooms plan={PLAN} files={CHOICE.files} room={room} reach={nearby ? 1 : Infinity} onRoom={onRoom} />}
          <Counter onCounts={setCounts} />
          <Grade />
        </SceneCanvas>
        <ScenePaused />
        {CHOICE.hasTestRooms && (
          <p className="pointer-events-none absolute top-4 left-4 bg-white px-3 py-2 text-small leading-none">
            Includes grey test rooms. Not the finished interior.
          </p>
        )}
      </section>

      <aside className="max-h-[50svh] overflow-y-auto p-5 text-small lg:max-h-none lg:w-[26rem]">
        <h1 className="text-[1.5rem] leading-snug">Room files</h1>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <label>
            Stand in{' '}
            <select className="bg-white px-2 py-1" value={room} onChange={(e) => setRoom(e.target.value)}>
              {PLAN.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={nearby} onChange={(e) => setNearby(e.target.checked)} /> Nearby rooms only
          </label>
          <button type="button" className="cursor-pointer bg-water px-3 py-2 leading-none text-white" onClick={() => setInside(!inside)}>
            {inside ? 'Leave the home' : 'Go back in'}
          </button>
        </div>

        <table className="mt-5 w-full text-left tabular-nums">
          <thead>
            <tr>
              <th className="font-medium">File</th>
              <th className="font-medium">Kind</th>
              <th className="font-medium">State</th>
              <th className="text-right font-medium">Size</th>
            </tr>
          </thead>
          <tbody>
            {files.map(([id, file]) => {
              const state = states[id];
              return (
                <tr key={id} data-file={id} data-state={state?.status ?? 'not held'} data-kind={file.status} className="border-t border-shuttering/30">
                  <td className="py-1.5" title={roomsIn(id).join(', ')}>{id}</td>
                  <td>{KIND[file.status]}</td>
                  <td>
                    {state?.status === 'failed' ? (
                      <button type="button" className="cursor-pointer underline" onClick={() => retry(id)}>
                        Failed. Try again
                      </button>
                    ) : state?.status === 'loading' ? (
                      `${Math.round((state.bytes / file.bytes) * 100)}%`
                    ) : state ? (
                      state.status === 'ready' ? `Ready, ${found[id]?.item.size ?? 0} items` : 'Waiting'
                    ) : (
                      'Not held'
                    )}
                  </td>
                  <td className="text-right">{Math.round(file.bytes / 1000)} kB</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="mt-6">
          <DayTrack store={useDay} onSeek={(progress) => useDay.setState({ progress })} />
        </div>
        {counts && !paused && (
          <p className="mt-4" data-counts={JSON.stringify(counts)}>
            On the graphics card: {counts.geometries} shapes, {counts.textures} images, {counts.programs} programs. Last frame: {counts.calls} draws,{' '}
            {Math.round(counts.triangles / 1000)}k triangles.
          </p>
        )}
      </aside>
    </main>
  );
}

/** Stands at a room's viewpoint. Drag to look around. Walking arrives with milestone D. */
function StandIn({ room }: { room: string }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const look = useRef({ yaw: 0, pitch: 0 });

  useEffect(() => {
    const { from, to } = PLAN.views.find((v) => v.room === room)!;
    camera.position.set(from[0], EYE, from[1]);
    look.current = { yaw: Math.atan2(from[0] - to[0], from[1] - to[1]), pitch: -0.08 };
    if (camera instanceof PerspectiveCamera) {
      camera.near = 0.05;
      camera.fov = 62;
      camera.updateProjectionMatrix();
    }
  }, [camera, room]);

  useEffect(() => {
    const canvas = gl.domElement;
    const drag = (event: PointerEvent) => {
      if (!event.buttons) return;
      look.current.yaw += event.movementX * 0.004;
      look.current.pitch = Math.min(1.4, Math.max(-1.4, look.current.pitch + event.movementY * 0.004));
    };
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointermove', drag);
    return () => canvas.removeEventListener('pointermove', drag);
  }, [gl]);

  useFrame(() => camera.rotation.set(look.current.pitch, look.current.yaw, 0, 'YXZ'), -3);
  return null;
}

/** Reads what three.js holds on the graphics card, twice a second. */
function Counter({ onCounts }: { onCounts: (counts: Counts) => void }) {
  const info = useThree((s) => s.gl.info) as WebGLInfo;
  const last = useRef(0);
  useEffect(() => {
    info.autoReset = false;
    return () => {
      info.autoReset = true;
    };
  }, [info]);
  useFrame(({ clock }) => {
    // Several passes make one picture, so they are added up and reset once a frame.
    const { calls, triangles } = info.render;
    info.reset();
    if (clock.elapsedTime - last.current < 0.5) return;
    last.current = clock.elapsedTime;
    onCounts({ ...info.memory, programs: info.programs?.length ?? 0, calls, triangles });
  }, -10);
  return null;
}
