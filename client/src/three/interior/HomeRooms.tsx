import { useCallback, useEffect, useRef } from 'react';
import type { Group, Object3D } from 'three';
import type { Stay } from '@/data/apartments/inside';
import { fileOf, type RoomFileId } from '@/data/apartments/roomFiles';
import { floorY } from '@/data/building';
import { compact } from '@/data/models';
import { ROOMS } from '@/data/rooms';
import { InteriorCamera } from '@/three/cameras/InteriorCamera';
import { OpenedHome } from './OpenedHome';
import type { RoomParts } from './rooms/readRoom';
import { Rooms } from './rooms/Rooms';
import type { Ground } from './walk/collision';
import { groundOf } from './walk/groundOf';

/** Phones keep only the rooms up to this many doors away. Settled on real phones in milestone G. */
const REACH = compact ? 1 : Infinity;

interface Props {
  tower: Object3D;
  /** Where the visitor is, or is about to be: what to load. */
  stay: Stay;
  /** Where the view already is. Null while still outside. */
  shown: Stay | null;
  still: boolean;
  /** The visitor walked into another room. */
  onRoom: (room: string) => void;
}

/** The room files in their place in the building, and the camera that stands in them. */
export function HomeRooms({ tower, stay, shown, still, onRoom: onWalkedInto }: Props) {
  const group = useRef<Group>(null);
  const limits = useRef<Ground | null>(null);
  const found = useRef(new Map<RoomFileId, RoomParts>());
  const onRoom = useCallback((file: RoomFileId, parts: RoomParts | null) => {
    if (parts) found.current.set(file, parts);
    else found.current.delete(file);
    if (file === 'shell') limits.current = null;
  }, []);
  const viewIn = useCallback((room: string) => found.current.get(fileOf(room))?.view.get(`${room}_Main`), []);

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

  const modelledOn = Number(plan.modelledIn.slice(0, 2));
  return (
    <>
      <group ref={group} position-y={floorY(home.floor) - floorY(modelledOn)} visible={shown !== null}>
        <Rooms plan={plan} files={ROOMS.files} room={stay.room} reach={REACH} onRoom={onRoom} />
      </group>
      {shown && (
        <>
          <OpenedHome root={tower} home={home} outside={plan.rooms.some((r) => r.id === shown.room && r.outside)} />
          <InteriorCamera stay={shown} still={still} viewIn={viewIn} ground={ground} solid={solid} onRoom={onWalkedInto} />
        </>
      )}
    </>
  );
}
