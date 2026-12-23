import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEST, choose, problems, shown, visit } from './app.ts';
import { DEVICES, wait } from './chrome.ts';
import { installMeter, type Memory } from './meter.ts';

const at = visit({ ...DEVICES.desktop, width: 1280, height: 800, dpr: 1 }, (page) => page.onLoad(`(${installMeter})()`));
const memory = () => at.page.run<Memory>('meter.memory()');
const graphics = (m: Memory) => m.texturesMB + m.targetsMB + m.buffersMB;
const mb = (n: number) => `${n.toFixed(1)} MB`;

test('going in and out ten times gives back all graphics memory', async () => {
  const { page } = at;
  await at.go(`/homes/0603${TEST}`);
  const outside: Memory[] = [];
  let inside: Memory | undefined;
  for (let i = 0; i < 10; i++) {
    await page.press('#enter-home');
    await page.until('document.querySelector("#room-name")');
    await shown(page);
    await wait(700);
    inside = await memory();
    await page.press('a', 'Back to the building');
    await page.until('document.querySelector("#enter-home")');
    await shown(page);
    await wait(700);
    outside.push(await memory());
  }
  // The first visit warms things up that are kept on purpose.
  const [second, last] = [outside[1], outside[9]];
  console.log(`outside ${mb(graphics(second))} after 2 visits, ${mb(graphics(last))} after 10; scripts ${second.heapMB} and ${last.heapMB} MB; inside ${mb(graphics(inside!))}`);
  assert.ok(Math.abs(graphics(last) - graphics(second)) < 1, 'graphics memory');
  assert.deepEqual([last.textures, last.buffers, last.programs], [second.textures, second.buffers, second.programs]);
  assert.ok(last.heapMB < second.heapMB * 1.25 + 5, `script memory grew from ${second.heapMB} to ${last.heapMB} MB`);
});

test('wandering through the rooms again and again does not add up either', async () => {
  const { page } = at;
  await at.go(`/homes/0603/inside${TEST}`);
  const after: number[] = [];
  for (let round = 0; round < 3; round++) {
    for (const room of ['Kitchen', 'Master bathroom', 'Bedroom 3', 'Living balcony', 'Utility room', 'Living room']) {
      await choose(page, 'Rooms', room);
      await page.until(`document.querySelector('h1').textContent === ${JSON.stringify(room)}`);
      await wait(100);
      await shown(page);
    }
    await wait(2500);
    after.push(graphics(await memory()));
  }
  console.log(`after each round of rooms ${after.map(mb).join(', ')}`);
  assert.ok(Math.abs(after[2] - after[1]) < 1);
});

test('moving between the pages lets each scene go', async () => {
  const { page } = at;
  await at.go('/');
  const sizes: number[] = [];
  for (let i = 0; i < 4; i++) {
    for (const [link, place] of [['Homes', '/homes'], ['Oriel', '/']]) {
      await page.press('header a', link);
      await page.until(`location.pathname === ${JSON.stringify(place)}`);
      await wait(400);
      await shown(page);
    }
    // Models are kept for four seconds, in case someone turns straight round.
    await wait(4600);
    const now = await memory();
    assert.equal(now.contexts, 1, 'the page before is gone');
    sizes.push(graphics(now));
  }
  console.log(`the hero, each time ${sizes.map(mb).join(', ')}`);
  assert.ok(Math.abs(sizes[3] - sizes[1]) < 1);
});

test('a lost graphics context comes back by itself', async () => {
  const { page } = at;
  await at.go(`/homes/0603/inside/living${TEST}`);
  await page.run('(window.lost = document.querySelector("canvas").getContext("webgl2").getExtension("WEBGL_lose_context")).loseContext()');
  await page.until('/3D view is paused/.test(document.body.innerText)');
  await wait(500);
  await page.run('window.lost.restoreContext()');
  await page.until('!/3D view is paused/.test(document.body.innerText)', 30_000);
  await shown(page);
  assert.equal(await page.run('document.querySelector("h1").textContent'), 'Living room');
});

test('nothing went wrong behind the scenes', () => assert.deepEqual(problems(at.page).filter((p) => !/Context Lost/i.test(p)), []));
