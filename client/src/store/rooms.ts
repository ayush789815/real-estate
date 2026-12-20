import { create } from 'zustand';
import type { RoomFileId } from '@/data/apartments/roomFiles';
import type { RoomStates } from '@/three/interior/rooms/RoomLibrary';

interface RoomsStore {
  /** Progress of each room file that is wanted at the moment. */
  states: RoomStates;
  /** Tries a failed room again. Does nothing while no home is open. */
  retry: (file: RoomFileId) => void;
}

export const useRooms = create<RoomsStore>(() => ({ states: {}, retry: () => undefined }));
