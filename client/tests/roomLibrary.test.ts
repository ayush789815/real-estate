import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RoomFileId } from '../src/data/apartments/roomFiles.ts';
import { RoomLibrary, type RoomStates } from '../src/three/interior/rooms/RoomLibrary.ts';

const FILES: RoomFileId[] = ['shell', 'foyer', 'living', 'kitchen'];
const settle = () => new Promise((r) => setTimeout(r, 0));

/** A library whose downloads finish only when told to. */
function setup(atOnce = 2) {
  const waiting = new Map<string, { done: () => void; fail: () => void; signal: AbortSignal; bytes: (n: number) => void }>();
  const asked: string[] = [];
  const shown = new Set<string>();
  const freed: string[] = [];
  let states: RoomStates = {};
  const library = new RoomLibrary<string>({
    urls: Object.fromEntries(FILES.map((f) => [f, f])),
    atOnce,
    load: (url, signal, bytes) => {
      asked.push(url);
      return new Promise((resolve, reject) => waiting.set(url, { done: () => resolve(url), fail: () => reject(new Error('no network')), signal, bytes }));
    },
    add: (file) => shown.add(file),
    remove: (file) => {
      shown.delete(file);
      freed.push(file);
    },
    changed: (s) => (states = s),
  });
  const status = () => Object.fromEntries(Object.entries(states).map(([f, s]) => [f, s.status]));
  return { library, waiting, asked, shown, freed, status, states: () => states };
}

test('the most urgent rooms load first, two at a time', async () => {
  const t = setup();
  t.library.want(FILES);
  assert.deepEqual(t.asked, ['shell', 'foyer']);
  assert.deepEqual(t.status(), { shell: 'loading', foyer: 'loading', living: 'waiting', kitchen: 'waiting' });
  t.waiting.get('foyer')!.done();
  await settle();
  assert.deepEqual(t.asked, ['shell', 'foyer', 'living']);
  assert.deepEqual([...t.shown], ['foyer']);
});

test('moving to another room changes what loads next', async () => {
  const t = setup(1);
  t.library.want(['shell', 'foyer', 'living', 'kitchen']);
  t.library.want(['shell', 'kitchen', 'living', 'foyer']);
  t.waiting.get('shell')!.done();
  await settle();
  assert.deepEqual(t.asked, ['shell', 'kitchen'], 'the download under way is kept');
});

test('a failed room does not hold up the others, and loads when retried', async (t0) => {
  t0.mock.method(console, 'warn', () => undefined);
  const t = setup(1);
  t.library.want(['shell', 'foyer']);
  t.waiting.get('shell')!.fail();
  await settle();
  assert.deepEqual(t.status(), { shell: 'failed', foyer: 'loading' });
  t.waiting.get('foyer')!.done();
  await settle();
  assert.deepEqual(t.asked, ['shell', 'foyer'], 'not tried again by itself');
  t.library.retry('foyer');
  t.library.retry('shell');
  t.waiting.get('shell')!.done();
  await settle();
  assert.deepEqual(t.status(), { shell: 'ready', foyer: 'ready' });
});

test('leaving frees every room and stops those on their way', async () => {
  const t = setup();
  t.library.want(FILES);
  t.waiting.get('shell')!.done();
  await settle();
  t.library.clear();
  assert.deepEqual(t.freed, ['shell']);
  assert.equal(t.waiting.get('foyer')!.signal.aborted, true);
  // One that had already arrived and couldn't be stopped is freed, not shown.
  t.waiting.get('foyer')!.done();
  t.waiting.get('living')!.done();
  await settle();
  assert.deepEqual([t.freed.sort(), [...t.shown], t.status()], [['foyer', 'living', 'shell'], [], {}]);
  assert.equal(t.asked.length, 3, 'nothing more is fetched after leaving');
});

test('coming straight back does not show a room twice', async () => {
  const t = setup();
  t.library.want(['foyer']);
  const first = t.waiting.get('foyer')!;
  t.library.clear();
  t.library.want(['foyer']);
  first.done();
  first.bytes(5);
  await settle();
  assert.deepEqual([[...t.shown], t.freed, t.states()], [[], ['foyer'], { foyer: { status: 'loading', bytes: 0 } }]);
  t.waiting.get('foyer')!.done();
  await settle();
  assert.deepEqual([...t.shown], ['foyer']);
});

test('rooms that have no file are left out', () => {
  const t = setup();
  t.library.want(['utility', 'shell']);
  assert.deepEqual(t.status(), { shell: 'loading' });
});
