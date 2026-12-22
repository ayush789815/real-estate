import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { Vector3 } from 'three';
import { bakeTestLight } from '../pipeline/rooms/bakeTestLight.ts';
import { checkRoom, LIGHT_KINDS } from '../pipeline/rooms/check.ts';
import { packLight, readLight, readStrengths, writeLight } from '../pipeline/rooms/lightMaps.ts';
import { readRooms } from '../pipeline/rooms/source.ts';
import { testRoomFile } from '../pipeline/rooms/testRooms.ts';
import { layOut, type LitSurface } from '../pipeline/rooms/unwrap.ts';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { ROOM_FILE_IDS } from '../src/data/apartments/roomFiles.ts';
import { bytesOf, type RoomFile } from '../src/data/apartments/roomSets.ts';

const folder = await mkdtemp(`${tmpdir()}/oriel-light-`);
after(() => rm(folder, { recursive: true }));

const picture = (name: string, width: number, height: number, color: (i: number) => number[], deep = true) => {
  const values = Array.from({ length: width * height }, (_, i) => color(i)).flat();
  const pixels = deep ? Uint16Array.from(values, (v) => Math.round(v * 65535)) : Uint8Array.from(values, (v) => Math.round(v * 255));
  return sharp(pixels, { raw: { width, height, channels: 3 } }).toColourspace(deep ? 'rgb16' : 'srgb').png().toFile(`${folder}/${name}.png`);
};

test('an artist’s three pictures arrive as the light that was baked, whatever strength they were baked at', async () => {
  const ramp = (i: number) => i / 255;
  await picture('master_sky', 16, 16, (i) => [ramp(i) * 0.9, ramp(i) * 0.9, ramp(i) * 0.9]);
  await picture('master_sun', 16, 16, (i) => [ramp(i) * 0.4, ramp(i) * 0.2, ramp(i) * 0.1]);
  await picture('master_lamps', 16, 16, () => [0.5, 0.5, 0.5]);
  await writeFile(`${folder}/strength.json`, JSON.stringify({ master: { sky: 1, sun: 4, lamps: 0.25 } }));
  const { pictures, issues } = await readLight(folder, 'master', await readStrengths(folder));
  assert.deepEqual(issues, []);
  const { image, size, scale, tint } = await packLight(pictures);
  const pixels = await sharp(image).raw().toBuffer();
  assert.equal(size, 16);
  // As the shader reads it: squared, times the scale, times the tint.
  const shown = (pixel: number, kind: number) => tint[kind].map((t) => (pixels[pixel * 3 + kind] / 255) ** 2 * scale[kind] * t);
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.006 + b * 0.02, `${a} should be ${b}`);
  for (const p of [0, 40, 128, 200, 250]) {
    shown(p, 0).forEach((v) => near(v, ramp(p) * 0.9));
    shown(p, 1).forEach((v, k) => near(v, (ramp(p) * [0.4, 0.2, 0.1][k]) / 4));
    shown(p, 2).forEach((v) => near(v, 2));
  }
});

test('light maps that can’t be right are reported', async () => {
  await picture('utility_sky', 16, 8, () => [0.1, 0.1, 0.1], false);
  await picture('utility_sun', 16, 16, () => [0, 0, 0]);
  await picture('utility_lamps', 16, 16, () => [0.1, 0.1, 0.1]);
  const { issues } = await readLight(folder, 'utility', {});
  const text = issues.map((i) => `${i.level}: ${i.message}`).join('\n');
  assert.match(text, /error: .*square and the same size/);
  assert.match(text, /warning: Only 8 bits deep.*utility_sky/);
  assert.match(text, /warning: Completely black: utility_sun/);
  await writeFile(`${folder}/strength.json`, JSON.stringify({ master: { sky: 0 } }));
  await assert.rejects(readStrengths(folder), /above 0/);
});

test('a room delivered again without light maps loses the old one', async () => {
  const flat = { size: 4, values: new Float32Array(16).fill(0.5), tint: [1, 1, 1] as [number, number, number] };
  const light = await writeLight(folder, '/rooms', 'foyer', { sky: flat, sun: flat, lamps: flat });
  assert.match(light!.url, /^\/rooms\/foyer_light\.webp\?v=[0-9a-f]{8}$/);
  const file: RoomFile = { url: '', bytes: 100, triangles: 1, status: 'draft', revision: null };
  assert.equal(bytesOf({ ...file, light }), 100 + light!.bytes);
  assert.equal(bytesOf(file), 100);
  assert.equal(await writeLight(folder, '/rooms', 'foyer', null), undefined);
  await assert.rejects(sharp(`${folder}/foyer_light.webp`).metadata());
});

test('every surface of the test rooms has a place of its own in the light map', () => {
  for (const file of ROOM_FILE_IDS) {
    const document = testRoomFile(file);
    const issues = checkRoom(document, readRooms(document, plan), file, plan, new Set(LIGHT_KINDS));
    assert.deepEqual(issues.filter((i) => i.code === 'light'), [], file);
  }
});

test('the bake follows the light: bright by the opening, dark behind a wall, nothing in a sealed box', async () => {
  const quad = (origin: LitSurface['origin'], u: LitSurface['u'], v: LitSurface['v']): LitSurface => ({ origin, u, v, albedo: 0.6, lamp: false });
  // A box 4 m deep whose near end is open, seen from inside.
  const box = (end: boolean) => [
    quad([0, 0, 4], [2, 0, 0], [0, 0, -4]),
    quad([0, 2, 0], [2, 0, 0], [0, 0, 4]),
    quad([0, 0, 4], [0, 0, -4], [0, 2, 0]),
    quad([2, 0, 0], [0, 0, 4], [0, 2, 0]),
    quad([0, 0, 0], [2, 0, 0], [0, 2, 0]),
    ...(end ? [quad([2, 0, 4], [-2, 0, 0], [0, 2, 0])] : []),
  ];
  const [open, sealed] = [layOut(box(false)), layOut(box(true))];
  const at = (map: Float32Array, { size, places }: typeof open, u: number, v: number) => map[(places[0].y + Math.floor(v * places[0].h)) * size + places[0].x + Math.floor(u * places[0].w)];
  const lamp = { position: [1, 1.8, 1] as const, power: 1 };
  const [[a], [b]] = await Promise.all([bakeTestLight([open], [lamp], new Vector3(0, 0.5, 1).normalize(), []), bakeTestLight([sealed], [], new Vector3(0, 0.5, 1).normalize(), [])]);
  assert.ok(at(a.sky, open, 0.5, 0.05) > 0.4, 'by the opening');
  assert.ok(at(a.sky, open, 0.5, 0.05) > 2.5 * at(a.sky, open, 0.5, 0.95), 'and less at the back');
  assert.ok(at(a.sun, open, 0.5, 0.95) > 0, 'the sun reaches the back by way of the floor and walls');
  assert.ok(at(a.lamps, open, 0.5, 0.75) > at(a.lamps, open, 0.5, 0.05), 'brightest under the lamp');
  for (const kind of LIGHT_KINDS) assert.ok(b[kind].every((v) => v < 1e-3), `${kind} leaks into a sealed box`);
});
