/**
 * Generates every model and texture the site needs.
 *
 *   npm run assets
 *
 * The output is a PLACEHOLDER: real, lit, navigable geometry built from code,
 * standing in until an architectural model is supplied. It only ever writes to
 * models/placeholder; real models come in through `npm run model`.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ALL_HOMES, ROOF_LEVEL } from '../src/data/building.ts';
import type { ModelSet } from '../src/data/modelSets.ts';
import { grassClump, tree } from './geometry/foliage.ts';
import { buildSite } from './geometry/site.ts';
import { buildTower } from './geometry/tower.ts';
import { ModelWriter, type TextureLibrary } from './lib/gltf.ts';
import { Mesher, Part, type MaterialName } from './lib/mesher.ts';
import { bakeOcclusion } from './lib/occlusion.ts';
import { writeManifest } from './lib/manifest.ts';
import { createRng } from './lib/random.ts';
import { bronze, concrete, leafCard, paving, timber, waterNormals } from './textures/index.ts';

const MODELS = 'models/placeholder';
const out = (path: string) => fileURLToPath(new URL(`../public/${path}`, import.meta.url));

type Written = { bytes: number; triangles: number };

/** UVs are stored in metres; each material's texture covers a known area. */
const TILE: Partial<Record<MaterialName, number>> = { Concrete: 2.4, Timber: 1.2, Paving: 3.6, Bronze: 2.2, Terrain: 40 };

function scaleUvs(parts: Part[]): void {
  for (const part of parts) {
    const tile = TILE[part.tag.material];
    if (tile) part.uv = part.uv.map((v) => v / tile);
  }
}

function mergeByMaterial(parts: Part[]): Part[] {
  const merged = new Mesher();
  for (const part of parts) merged.raw({ material: part.tag.material }, part);
  return merged.parts;
}

async function writeHero(parts: Part[], textures: TextureLibrary): Promise<Written> {
  const writer = new ModelWriter('Tower', textures);
  for (const part of mergeByMaterial(parts)) {
    writer.node(`Tower_${part.tag.material}`).setMesh(writer.mesh(`Tower_${part.tag.material}`, part));
  }
  return writer.write(out(`${MODELS}/tower.hero.glb`));
}

async function writeExplorer(parts: Part[], textures: TextureLibrary): Promise<Written> {
  const writer = new ModelWriter('Tower', textures);
  const floors = Array.from({ length: ROOF_LEVEL + 1 }, (_, floor) => {
    const name = floor === ROOF_LEVEL ? 'Roof' : `Floor_${String(floor).padStart(2, '0')}`;
    return writer.node(name, undefined, { floor });
  });
  const homes = new Map(ALL_HOMES.map((h) => [h.id, writer.node(`Unit_${h.id}`, floors[h.floor], { floor: h.floor, unit: h.id })]));
  for (const part of parts) {
    const { floor = 0, home, material } = part.tag;
    const parent = home ? homes.get(home)! : floors[floor];
    const name = `${parent.getName()}_${material}`;
    writer.node(name, parent).setMesh(writer.mesh(name, part));
  }
  return writer.write(out(`${MODELS}/tower.explorer.glb`));
}

async function writeSite(parts: Part[], placements: ReturnType<typeof buildSite>, textures: TextureLibrary): Promise<Written> {
  const writer = new ModelWriter('Site', textures);
  for (const part of parts) {
    writer.node(`Site_${part.tag.material}`).setMesh(writer.mesh(`Site_${part.tag.material}`, part));
  }
  const plants: Record<keyof typeof placements, Mesher> = {
    TreeTall: new Mesher(),
    TreeSmall: new Mesher(),
    TreeFar: new Mesher(),
    Grass: new Mesher(),
  };
  tree(plants.TreeTall, createRng(3), { height: 11, spread: 0.62, cards: 2600, cardSize: 0.85, levels: 3, leaf: '#7d8f4e', bark: '#6f675c' });
  tree(plants.TreeSmall, createRng(8), { height: 7.5, spread: 0.8, cards: 1500, cardSize: 0.75, levels: 3, leaf: '#8d8f4a', bark: '#7c7468' });
  tree(plants.TreeFar, createRng(5), { height: 10, spread: 0.6, cards: 110, cardSize: 2.6, levels: 1, leaf: '#66794a', bark: '#5a544b', distant: true });
  grassClump(plants.Grass, { material: 'Grass' }, createRng(6), 30, 1.15);
  for (const key of Object.keys(plants) as (keyof typeof plants)[]) {
    for (const part of plants[key].parts) {
      const name = `${key}_${part.tag.material}`;
      const node = writer.node(name).setMesh(writer.mesh(name, part));
      writer.instances(node, placements[key]);
    }
  }
  return writer.write(out(`${MODELS}/site.glb`));
}

const time = async <T>(label: string, run: () => T | Promise<T>): Promise<T> => {
  const start = performance.now();
  const value = await run();
  console.log(`${label} (${((performance.now() - start) / 1000).toFixed(1)}s)`);
  return value;
};

await mkdir(out(MODELS), { recursive: true });
await mkdir(out('textures'), { recursive: true });

const textures = await time('Textures', async (): Promise<TextureLibrary> => {
  const [c, t, p, b, leaf, water] = await Promise.all([concrete(), timber(), paving(), bronze(), leafCard(), waterNormals()]);
  await writeFile(out('textures/water-normal.webp'), water);
  return { concrete: c, timber: t, paving: p, bronze: b, leaf };
});

const tower = new Mesher();
const site = new Mesher();
const placements = await time('Geometry', () => {
  buildTower(tower);
  return buildSite(site);
});
await time('Baked sky visibility', () => bakeOcclusion([...tower.parts, ...site.parts]));
scaleUvs([...tower.parts, ...site.parts]);

await time('Models', async () => {
  const file = (name: string, written: Written) => ({ url: `/${MODELS}/${name}.glb`, ...written });
  const set: ModelSet = {
    id: 'placeholder',
    status: 'placeholder',
    revision: null,
    files: {
      towerHero: file('tower.hero', await writeHero(tower.parts, textures)),
      towerExplorer: file('tower.explorer', await writeExplorer(tower.parts, textures)),
      site: file('site', await writeSite(site.parts, placements, textures)),
    },
  };
  await writeManifest(set);
});
