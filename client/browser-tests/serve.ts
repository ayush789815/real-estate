/** Builds the site into a folder of its own and serves it the way a web host would. */
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLIENT = fileURLToPath(new URL('..', import.meta.url));
const SITE = join(CLIENT, '.cache/browser-tests');
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary',
};

export function build(): void {
  const { status, stderr } = spawnSync(process.execPath, [join(CLIENT, '../node_modules/vite/bin/vite.js'), 'build', '--outDir', SITE, '--emptyOutDir', '--logLevel', 'error'], { cwd: CLIENT, encoding: 'utf8' });
  if (status !== 0) throw new Error(`The site could not be built\n${stderr}`);
}

export async function serve(): Promise<{ url: string; stop: () => void }> {
  const server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname));
    const file = await readFile(join(SITE, path)).catch(() => null);
    // Addresses that aren't files are the app's own.
    response.setHeader('content-type', TYPES[file ? extname(path) : '.html'] ?? 'application/octet-stream');
    response.end(file ?? (await readFile(join(SITE, 'index.html'))));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, stop: () => {
      server.closeAllConnections();
      server.close();
    } };
}
