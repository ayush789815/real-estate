import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Group, Object3D } from 'three';
import { roomInView, type Stay } from '@/data/apartments/inside';
import { fileOf, type RoomFileId } from '@/data/apartments/roomFiles';
import { floorY } from '@/data/building';
import { ROOMS } from '@/data/rooms';
import { useInterior } from '@/store/interior';
import { InteriorCamera } from '@/three/cameras/InteriorCamera';
import { TourCamera } from '@/three/cameras/TourCamera';
import { DEVICE } from '@/three/core/quality';
import { Hotspots } from './hotspots/Hotspots';
import { SpotField } from './hotspots/SpotField';
import { OpenedHome } from './OpenedHome';
import { RoomMirror } from './RoomMirror';
import { RoomProbes } from './RoomProbes';
import { Sightlines } from './Sightlines';
import type { LoadedRoom } from './rooms/loadRoom';
import type { RoomParts } from './rooms/readRoom';
import { Rooms } from './rooms/Rooms';
import type { Ground } from './walk/collision';
import { groundOf } from './walk/groundOf';

interface Props {
  tower: Object3D;
  /** Where the visitor is, or is about to be: what to load. */
  stay: Stay;
  /** Where the view already is. Null while still outside. */
  shown: Stay | null;
  still: boolean;
  /** The visitor, or the tour, came into another room. */
  onRoom: (room: string) => void;
  /** The tour came to another stop, or wants to be cut to it. */
  onStop: (room: string) => void;
}

/** The one room with a mirror large enough, and near enough, to need a true reflection. */
const MIRRORED = 'MasterBath';

/** The room files in their place in the building, and the camera that walks or tours them. */
export function HomeRooms({ tower, stay, shown, still, onRoom: onEntered, onStop }: Props) {
  const group = useRef<Group>(null);
  const limits = useRef<Ground | null>(null);
  const found = useRef(new Map<RoomFileId, RoomParts>());
  /** The same as `found`, for what has to follow when a room comes or goes. */
  const [parts, setParts] = useState<ReadonlyMap<RoomFileId, RoomParts>>(new Map());
  const [loaded, setLoaded] = useState<ReadonlyMap<RoomFileId, LoadedRoom>>(new Map());
  const field = useMemo(() => new SpotField(), []);
  const onRoom = useCallback((file: RoomFileId, parts: RoomParts | null, room: LoadedRoom | null) => {
    if (parts) found.current.set(file, parts);
    else found.current.delete(file);
    if (file === 'shell') limits.current = null;
    setParts(new Map(found.current));
    setLoaded((before) => {
      const rooms = new Map(before);
      if (room) rooms.set(file, room);
      else rooms.delete(file);
      return rooms;
    });
  }, []);
  const viewIn = useCallback((room: string) => found.current.get(fileOf(room))?.view.get(`${room}_Main`), []);
  const tourViewIn = useCallback((room: string) => found.current.get(fileOf(room))?.view.get(`${room}_Tour`), []);
  const covered = useInterior((s) => s.covered);

  const { home, plan } = shown ?? stay;
  useEffect(() => {
    limits.current = null;
  }, [home, plan, tower]);
  // Worked out on first use, when the rooms and the building stand where they belong.
  const ground = useCallback(() => {
    const shell = found.current.get('shell');
    if (!limits.current && shell) limits.current = groundOf(plan, home, shell, tower);
    return limits.current;
  }, [plan, home, tower]);
  const solid = useCallback(() => (group.current ? [group.current, tower] : [tower]), [tower]);

  const mirrored = shown?.room === MIRRORED ? parts.get(fileOf(MIRRORED))?.room.get(MIRRORED) : undefined;
  const modelledOn = Number(plan.modelledIn.slice(0, 2));
  return (
    <>
      <group ref={group} position-y={floorY(home.floor) - floorY(modelledOn)} visible={shown !== null}>
        <Rooms plan={plan} files={ROOMS.files} room={roomInView(stay, shown, covered)} reach={DEVICE.budget.reach} onRoom={onRoom} />
      </group>
      {shown && (
        <>
          <OpenedHome root={tower} home={home} outside={plan.rooms.some((r) => r.id === shown.room && r.outside)} />
          {shown.tour ? (
            <TourCamera stay={shown} stop={stay.tour ? stay.room : shown.room} still={still} viewIn={tourViewIn} ground={ground} field={field} onRoom={onEntered} onStop={onStop} />
          ) : (
            <InteriorCamera stay={shown} still={still} viewIn={viewIn} ground={ground} solid={solid} field={field} onRoom={onEntered} />
          )}
          <Sightlines plan={plan} rooms={loaded} all={mirrored !== undefined} />
          <RoomProbes rooms={loaded} plan={plan} floor={floorY(home.floor)} room={shown.room} />
          {mirrored && <RoomMirror room={mirrored} />}
          <Hotspots parts={parts} stay={shown} field={field} />
        </>
      )}
    </>
  );
}
