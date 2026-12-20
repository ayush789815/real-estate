import { CORNER_BAY } from './apartments/cornerBay';
import { planOf } from './apartments/inside';
import { ROOM_FILE_IDS } from './apartments/roomFiles';
import { chooseRooms, type RoomSet } from './apartments/roomSets';
import type { Home } from './homes';
import type { ModelStatus } from './modelSets';

const sets = Object.values(import.meta.glob<RoomSet>('./apartment-sets/*.json', { eager: true, import: 'default' }));
const asked = new URLSearchParams(window.location.search).get('rooms');

export const roomsFor = (requested: string | null) => chooseRooms(sets, CORNER_BAY.id, requested);

/** Chosen once per visit. ?rooms=test or ?rooms=draft lets us in before the real rooms are finished. */
export const ROOMS = roomsFor(asked);
const complete = Object.keys(ROOMS.files).length === ROOM_FILE_IDS.length;
const preview = asked !== null && complete;

/** How finished the rooms are as a whole: no better than the least finished one. */
export const ROOMS_STATUS: ModelStatus = ROOMS.hasTestRooms ? 'placeholder' : Object.values(ROOMS.files).some((f) => f.status === 'draft') ? 'draft' : 'approved';

/** Visitors can walk in once every room is real. Until then it takes the private address. */
export const canEnter = (home: Home): boolean => planOf(home) !== undefined && (ROOMS.open || preview);
/** The home to point to from homes with another layout, or null while nobody can enter any. */
export const SHOW_HOME: string | null = ROOMS.open || preview ? CORNER_BAY.modelledIn : null;

/** Keeps the private address private but lasting, so a reload or a shared link still works. */
export const withRooms = (path: string): string => (preview && !ROOMS.open ? `${path}?rooms=${encodeURIComponent(asked)}` : path);
