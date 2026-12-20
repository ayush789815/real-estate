/**
 * Builds grey TEST ROOMS from the floor plan: true sizes, no design. They exist
 * to test walking, the tour, loading and the import itself, and must never be
 * shown as the finished home. They are written the way an artist would deliver
 * real rooms, then go through the same importer.
 *
 *   npm run rooms:test
 */
import { NodeIO } from '@gltf-transform/core';
import { mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ROOM_FILE_IDS } from '../src/data/apartments/roomFiles.ts';
import { testRoomFile } from './rooms/testRooms.ts';

const folder = fileURLToPath(new URL('../.cache/test-rooms/', import.meta.url));
await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
for (const file of ROOM_FILE_IDS) await new NodeIO().write(`${folder}${file}.glb`, testRoomFile(file));
console.log(`Wrote ${ROOM_FILE_IDS.length} files of grey test rooms`);
