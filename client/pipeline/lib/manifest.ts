import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { ModelSet } from '../../src/data/modelSets.ts';

/** Tells the app what a model folder contains: addresses, real file sizes and whether it is approved. */
export async function writeManifest(set: ModelSet): Promise<void> {
  const folder = new URL('../../src/data/model-sets/', import.meta.url);
  await mkdir(folder, { recursive: true });
  await writeFile(fileURLToPath(new URL(`${set.id}.json`, folder)), `${JSON.stringify(set, null, 2)}\n`);
}
