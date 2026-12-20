/**
 * Brings a model exported from Blender into the site.
 *
 *   npm run model                              check, then build a private draft
 *   npm run model -- --check                   check only, write nothing
 *   npm run model -- --publish                 build the model visitors will see
 *   npm run model -- --publish --approved "Rev C, 12 Jan 2027"
 *
 * Reads tower.glb and site.glb (either or both) from assets/source, and light
 * masks from assets/source/masks. See docs/MODEL-SPEC.md for what they contain.
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Document } from '@gltf-transform/core';
import type { ModelSet, ModelStatus } from '../src/data/modelSets.ts';
import { writeManifest } from './lib/manifest.ts';
import { BUDGET, checkModel, type Part } from './model/check.ts';
import { bakeLight, tessellate } from './model/light.ts';
import { DESKTOP_TEXTURES, PHONE_TEXTURES, simplify, writeModel } from './model/output.ts';
import { collect, readSource, triangles, type Piece, type SourceModel } from './model/source.ts';

const { values: args } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    publish: { type: 'boolean', default: false },
    approved: { type: 'string' },
    force: { type: 'boolean', default: false },
    source: { type: 'string', default: fileURLToPath(new URL('../../assets/source', import.meta.url)) },
  },
});

const fail = (message: string): never => {
  console.error(`\n${message}\n`);
  process.exit(1);
};
const thousands = (n: number) => `${Math.round(n / 1000)}k`;
const megabytes = (n: number) => `${(n / 1e6).toFixed(2)} MB`;

if (args.approved !== undefined && !args.publish) fail('--approved only makes sense with --publish.');
if (args.approved?.trim() === '') fail('Say which drawing revision was approved, for example --approved "Rev C".');

// npm runs this from client/, but a path is usually typed relative to where the person is.
const folder = [process.cwd(), process.env.INIT_CWD ?? ''].map((from) => resolve(from, args.source)).find(existsSync) ?? resolve(args.source);
const parts = (['tower', 'site'] as Part[]).filter((part) => existsSync(`${folder}/${part}.glb`));
if (!parts.length) fail(`No tower.glb or site.glb in ${folder}. Export the model from Blender and put it there.`);

// Read and check
interface Loaded {
  document: Document;
  model: SourceModel;
  masks: Map<string, Uint8Array>;
}
const loaded = new Map<Part, Loaded>();
let errors = 0;
for (const part of parts) {
  const document = await readSource(`${folder}/${part}.glb`).catch((error: Error) =>
    fail(`${part}.glb can't be read as a GLB. Export it again from Blender as glTF Binary. (${error.message})`),
  );
  const model = collect(document, { instancing: part === 'site' });
  const masks = new Map<string, Uint8Array>();
  if (existsSync(`${folder}/masks`)) {
    for (const file of await readdir(`${folder}/masks`)) {
      const match = new RegExp(`^${part}_([a-z])\\.png$`, 'i').exec(file);
      if (match) masks.set(match[1].toLowerCase(), await readFile(`${folder}/masks/${file}`));
    }
  }
  loaded.set(part, { document, model, masks });

  const issues = checkModel(document, model, part, new Set(masks.keys()));
  console.log(`\n${part}.glb: ${thousands(triangles(model.pieces))} triangles, ${model.pieces.length} parts, ${model.lamps.length} lamps, ${masks.size} light masks`);
  for (const level of ['error', 'warning'] as const) {
    for (const issue of issues.filter((i) => i.level === level)) console.log(`  ${level === 'error' ? 'Error  ' : 'Warning'}  ${issue.message}`);
  }
  if (!issues.length) console.log('  No problems found');
  errors += issues.filter((i) => i.level === 'error').length;
}
if (errors && !args.force) fail(`${errors} error${errors > 1 ? 's' : ''} to fix before this can be used. Nothing was written.`);
if (args.check) process.exit(0);

// Build
const id = args.publish ? 'production' : 'draft';
const status: ModelStatus = args.approved ? 'approved' : 'draft';
const revision = args.approved ?? null;
const out = fileURLToPath(new URL(`../public/models/${id}`, import.meta.url));
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const set: ModelSet = { id, status, revision, files: {} };

const KEEP_WHOLE = new Set(['glass', 'leaf', 'grass', 'lamp', 'ground', 'unknown']);
/** Shading detail is only worth its vertices near the building. */
const isNear = (piece: Piece) => piece.position.every((v, i) => i % 3 === 1 || Math.abs(v) < 80);
const divide = (pieces: Piece[], cell: number) =>
  pieces.map((p) => (KEEP_WHOLE.has(p.role) || p.mask || !isNear(p) ? p : tessellate(p, cell)));

/** The finest shading that still fits the triangle budget. */
function fit(pieces: Piece[], limit: number, cells: number[]): Piece[] {
  let best = pieces;
  for (const cell of cells) {
    best = divide(pieces, cell);
    if (triangles(best) <= limit) return best;
  }
  return triangles(best) <= limit ? best : pieces;
}

const CELLS = [1.2, 1.7, 2.4, 3.4];
const lamps = [...loaded.values()].flatMap((l) => l.model.lamps);
const ready = new Map(parts.map((part) => [part, fit(loaded.get(part)!.model.pieces, BUDGET[part], CELLS)]));
console.log('\nCalculating light…');
bakeLight([...ready.values()].flat(), lamps, { withGround: !ready.has('site') });

const common = { status, revision };
const report = (label: string, file: { bytes: number; triangles: number }) =>
  console.log(`  ${label.padEnd(20)} ${megabytes(file.bytes).padStart(8)}  ${thousands(file.triangles).padStart(5)} triangles`);

const tower = loaded.get('tower');
if (tower) {
  const pieces = ready.get('tower')!;
  const base = { ...common, title: 'Tower', masks: tower.masks, textureSize: DESKTOP_TEXTURES };
  const write = async (key: 'towerHero' | 'towerLow' | 'towerExplorer', name: string, shapes: Piece[], options: Parameters<typeof writeModel>[3]) => {
    const file = await writeModel(`${out}/${name}.glb`, tower.document, shapes, options);
    set.files[key] = { url: `/models/${id}/${name}.glb`, ...file };
    report(`${name}.glb`, file);
  };
  await write('towerHero', 'tower.hero', pieces, { ...base, grouping: 'material' });
  await write('towerExplorer', 'tower.explorer', pieces, { ...base, grouping: 'home' });

  let low: Piece[] = [];
  // Leave the shapes alone if they already fit; simplifying bends slim parts first.
  for (const error of [0, 0.005, 0.01, 0.025, 0.05, 0.1]) {
    low = fit(error ? await simplify(tower.model.pieces, error) : tower.model.pieces, BUDGET.towerLow, [2.4, 3.4, 5]);
    if (triangles(low) <= BUDGET.towerLow) break;
  }
  bakeLight(low, lamps, { withGround: true });
  await write('towerLow', 'tower.hero.low', low, { ...base, grouping: 'material', textureSize: PHONE_TEXTURES });
  if (set.files.towerLow!.triangles > BUDGET.towerLow) {
    console.log(`  Warning  The reduced version is over its ${thousands(BUDGET.towerLow)} limit. Ask the artist for a simpler tower for phones`);
  }
}

const site = loaded.get('site');
if (site) {
  const file = await writeModel(`${out}/site.glb`, site.document, ready.get('site')!, {
    ...common,
    title: 'Site',
    grouping: 'material',
    textureSize: DESKTOP_TEXTURES,
    masks: site.masks,
    repeated: site.model.repeated,
  });
  set.files.site = { url: `/models/${id}/site.glb`, ...file };
  report('site.glb', file);
}

await writeManifest(set);
console.log(
  args.publish
    ? `\nPublished to the site${revision ? `, approved against ${revision}` : ' with a "Draft model" notice, because no approval was given'}.\n`
    : '\nDraft ready. Visitors still see the current model; open the site with ?model=draft to see this one.\n',
);
