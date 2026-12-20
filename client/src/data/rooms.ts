import { CORNER_BAY } from './apartments/cornerBay';
import { chooseRooms, type RoomSet } from './apartments/roomSets';

const sets = Object.values(import.meta.glob<RoomSet>('./apartment-sets/*.json', { eager: true, import: 'default' }));

/** Chosen once per visit. ?rooms=draft or ?rooms=test shows rooms that visitors can't see. */
export const roomsFor = (requested: string | null) => chooseRooms(sets, CORNER_BAY.id, requested);
