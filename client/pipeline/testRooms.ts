/**
 * Builds grey TEST ROOMS from the floor plan: true sizes, no design. They exist
 * to test walking, the tour, light, loading and the import itself, and must
 * never be shown as the finished home. They are written the way an artist would
 * deliver real rooms, light maps included, then go through the same importer.
 *
 *   npm run rooms:test
 */
import { NodeIO } from '@gltf-transform/core';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { ROOM_FILE_IDS } from '../src/data/apartments/roomFiles.ts';
import { BUILDING, floorY } from '../src/data/building.ts';
import { SUN_BAKE_HOUR } from '../src/data/sunPath.ts';
import { sunDirection } from '../src/three/daylight/sun.ts';
import { bakeTestLight } from './rooms/bakeTestLight.ts';
import { LIGHT_KINDS } from './rooms/check.ts';
import type { Strengths } from './rooms/lightMaps.ts';
import { readRooms } from './rooms/source.ts';
import { buildTestRooms } from './rooms/testRooms.ts';
import type { LitSurface } from './rooms/unwrap.ts';

const folder = fileURLToPath(new URL('../.cache/test-rooms/', import.meta.url));
await rm(folder, { recursive: true, force: true });
await mkdir(`${folder}light`, { recursive: true });

const built = ROOM_FILE_IDS.map((file) => ({ file, ...buildTestRooms(file) }));
const lamps = built.flatMap(({ document }) => readRooms(document, plan).lamps);
for (const { file, document } of built) await new NodeIO().write(`${folder}${file}.glb`, document);

console.log('Working out how light travels through the test rooms…');
// The balconies of the floor above, which keep high light out.
const top = floorY(Number(plan.modelledIn.slice(0, 2))) + BUILDING.floorHeight - BUILDING.slab;
const above = plan.rooms.filter((r) => r.outside).flatMap((r) => r.area).map(([x0, z0, x1, z1]): LitSurface => ({ origin: [x0, top, z0], u: [x1 - x0, 0, 0], v: [0, 0, z1 - z0], albedo: 0.5, lamp: false }));
const maps = await bakeTestLight(built.map((b) => b.layout), lamps, sunDirection(SUN_BAKE_HOUR), above);
const strengths: Strengths = {};
for (const [i, { file, layout: { size } }] of built.entries()) {
  strengths[file] = {};
  for (const kind of LIGHT_KINDS) {
    const light = maps[i][kind];
    // As bright as the picture can hold, and written down, as asked of the artist.
    const strength = 0.95 / Math.max(0.01, light.reduce((a, b) => Math.max(a, b), 0));
    strengths[file][kind] = strength;
    const pixels = Uint16Array.from({ length: size * size * 3 }, (_, k) => Math.round(Math.min(1, light[Math.floor(k / 3)] * strength) * 65535));
    await sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).toColourspace('rgb16').png().toFile(`${folder}light/${file}_${kind}.png`);
  }
}
await writeFile(`${folder}light/strength.json`, JSON.stringify(strengths, null, 2));
console.log(`Wrote ${ROOM_FILE_IDS.length} files of grey test rooms and their light`);
