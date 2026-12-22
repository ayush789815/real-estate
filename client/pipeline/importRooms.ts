/**
 * Brings room files exported from Blender into the site. Deliver one room or
 * all of them: only the files found are replaced.
 *
 *   npm run rooms                              check, then build a private draft
 *   npm run rooms -- --check                   check only, write nothing
 *   npm run rooms -- --publish                 replace rooms visitors will see
 *   npm run rooms -- --publish --approved "Rev B, 3 Feb 2027"
 *
 * Reads assets/source/apartments/corner-bay/*.glb, and light maps from its
 * light folder. See docs/INTERIOR-SPEC.md for what they contain.
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { Document } from '@gltf-transform/core';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { ROOM_FILE_IDS, isRoomFile, type RoomFileId } from '../src/data/apartments/roomFiles.ts';
import type { RoomSet } from '../src/data/apartments/roomSets.ts';
import type { ModelStatus } from '../src/data/modelSets.ts';
import type { Issue } from './model/check.ts';
import { readSource } from './model/source.ts';
import { checkRoom, LIGHT_KINDS } from './rooms/check.ts';
import { readLight, readStrengths, writeLight, type LightPicture } from './rooms/lightMaps.ts';
import { readRooms, type RoomSource } from './rooms/source.ts';
import { lightRooms, writeRoom } from './rooms/write.ts';

const { values: args } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    publish: { type: 'boolean', default: false },
    approved: { type: 'string' },
    force: { type: 'boolean', default: false },
    /** Used by `npm run rooms:test` for the generated stand-ins. */
    test: { type: 'boolean', default: false },
    source: { type: 'string', default: fileURLToPath(new URL(`../../assets/source/apartments/${plan.id}`, import.meta.url)) },
  },
});
const fail = (message: string): never => {
  console.error(`\n${message}\n`);
  process.exit(1);
};
const thousands = (n: number) => `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`;

if (args.approved !== undefined && !args.publish) fail('--approved only makes sense with --publish.');
if (args.approved?.trim() === '') fail('Say what was approved, for example --approved "Rev B".');
if (args.test && args.publish) fail('Test rooms can never be published.');

const folder = [process.cwd(), process.env.INIT_CWD ?? ''].map((from) => resolve(from, args.source)).find(existsSync) ?? resolve(args.source);
const found = existsSync(folder) ? (await readdir(folder)).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)) : [];
const strangers = found.filter((f) => !isRoomFile(f));
if (strangers.length) fail(`Not a room file: ${strangers.map((f) => `${f}.glb`).join(', ')}. Use ${ROOM_FILE_IDS.map((f) => `${f}.glb`).join(', ')}`);
const files = ROOM_FILE_IDS.filter((f) => found.includes(f));
if (!files.length) fail(`No room files in ${folder}. Export them from Blender and put them there.`);

// Read and check
type Light = Record<(typeof LIGHT_KINDS)[number], LightPicture>;
const loaded = new Map<RoomFileId, { document: Document; source: RoomSource; light: Light | null }>();
const lightFolder = `${folder}/light`;
const maps = existsSync(lightFolder) ? await readdir(lightFolder) : [];
const strengths = await readStrengths(lightFolder).catch((error: Error) => fail(error.message));
const all: Issue[] = [];
for (const file of files) {
  const { document, source } = await readSource(`${folder}/${file}.glb`)
    .then((doc) => ({ document: doc, source: readRooms(doc, plan) }))
    .catch((error: Error) => fail(`${file}.glb is damaged or isn't a GLB. Export it again from Blender as glTF Binary. (${error.message})`));
  const lights = new Set(maps.map((m) => new RegExp(`^${file}_(sky|sun|lamps)\\.png$`).exec(m)?.[1]).filter((k) => k !== undefined));
  const issues = checkRoom(document, source, file, plan, lights);
  const baked = LIGHT_KINDS.every((k) => lights.has(k)) ? await readLight(lightFolder, file, strengths).catch((error: Error) => fail(`A light map of ${file} is damaged. (${error.message})`)) : null;
  if (baked) issues.push(...baked.issues);
  loaded.set(file, { document, source, light: baked?.pictures ?? null });
  all.push(...issues);
  const count = source.meshes.flatMap((m) => m.pieces).reduce((sum, p) => sum + p.index.length / 3, 0);
  console.log(`\n${file}.glb: ${thousands(count)} triangles, ${source.meshes.length} objects, ${source.named.filter((n) => n.purpose === 'item').length} items`);
  for (const level of ['error', 'warning'] as const) {
    for (const issue of issues.filter((i) => i.level === level)) console.log(`  ${level === 'error' ? 'Error  ' : 'Warning'}  ${issue.message}`);
  }
  if (!issues.length) console.log('  No problems found');
}
const errors = all.filter((i) => i.level === 'error').length;
if (errors && (!args.force || args.publish)) fail(`${errors} error${errors > 1 ? 's' : ''} to fix before this can be used. Nothing was written.`);
if (args.approved && all.some((i) => i.code === 'items')) fail('A room can only be approved with all its furniture. Nothing was written.');
if (args.check) process.exit(0);

// Build
const id: RoomSet['id'] = args.test ? 'test' : args.publish ? 'production' : 'draft';
const status: ModelStatus = args.test ? 'placeholder' : args.approved ? 'approved' : 'draft';
const base = `/models/apartments/${plan.id}/${id}`;
const out = fileURLToPath(new URL(`../public${base}`, import.meta.url));
const manifest = fileURLToPath(new URL(`../src/data/apartment-sets/${plan.id}.${id}.json`, import.meta.url));
await mkdir(out, { recursive: true });
await mkdir(fileURLToPath(new URL('../src/data/apartment-sets', import.meta.url)), { recursive: true });

console.log('\nCalculating light…');
lightRooms([...loaded.values()].map((l) => l.source));
const before: RoomSet | null = existsSync(manifest) ? (JSON.parse(await readFile(manifest, 'utf8')) as RoomSet) : null;
const set: RoomSet = { id, plan: plan.id, files: { ...before?.files } };
for (const [file, { document, source, light: pictures }] of loaded) {
  const revision = args.approved ?? null;
  const { bytes, triangles, hash } = await writeRoom(`${out}/${file}.glb`, document, source, { file, status, revision });
  const light = await writeLight(out, base, file, pictures);
  // The hash makes browsers fetch a replaced room instead of showing the one they kept.
  set.files[file] = { url: `${base}/${file}.glb?v=${hash}`, bytes, triangles, status, revision, ...(light && { light }) };
  console.log(`  ${`${file}.glb`.padEnd(18)} ${`${Math.round(bytes / 1000)} kB`.padStart(8)}  ${thousands(triangles).padStart(6)} triangles  ${light ? `${`${Math.round(light.bytes / 1000)} kB`.padStart(8)} of light` : '  simple light'}`);
}
set.files = Object.fromEntries(ROOM_FILE_IDS.filter((f) => set.files[f]).map((f) => [f, set.files[f]]));
await writeFile(manifest, `${JSON.stringify(set, null, 2)}\n`);

const kept = Object.keys(set.files).length - files.length;
console.log(
  `\n${files.length} room file${files.length > 1 ? 's' : ''} written to the ${id} set${kept ? `, ${kept} left as they were` : ''}.` +
    (id === 'draft' ? ' Visitors see no change; add ?rooms=draft to the address to see it.' : '') +
    '\n',
);
