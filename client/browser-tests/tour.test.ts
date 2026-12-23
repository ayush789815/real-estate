import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOUR_SECONDS_LIMIT, TEST, choose, heading, look, names, problems, rest, shown, visit, where } from './app.ts';
import { DEVICES, wait } from './chrome.ts';

const at = visit({ ...DEVICES.desktop, width: 1280, height: 800, dpr: 1 });

test('mouse look holds the pointer, turns the view, and Escape gives it back', async () => {
  const { page } = at;
  await at.go(`/homes/0603/inside/living${TEST}`);
  const start = await rest(page);
  await page.press('button', 'Mouse look');
  await page.until('document.pointerLockElement !== null', 5000);
  assert.ok(await page.run('document.body.textContent.includes("Esc to free the pointer")'));
  for (let i = 0; i < 10; i++) await page.mouse('mouseMoved', 640 + i * 30, 400);
  await wait(300);
  const turned = await where(page);
  assert.ok(Math.abs(turned.turn - start.turn) > 5, 'the mouse turns the view without a button');
  await page.key('w', 500);
  const walked = await rest(page);
  assert.ok(Math.hypot(walked.x - turned.x, walked.z - turned.z) > 0.3, 'and the keys still walk');
  // The browser itself listens for Escape, which can't be pressed from here; letting go does the same.
  await page.run('document.exitPointerLock()');
  await page.until('document.pointerLockElement === null');
  await page.until('document.activeElement.textContent === "Mouse look"');
});

test('daylight and evening light every room differently', async () => {
  const { page } = at;
  for (const room of ['living', 'master', 'common-bath']) {
    await at.go(`/homes/0603/inside/${room}${TEST}`);
    const day = await look(page);
    await page.press('button', 'Evening');
    await wait(2300);
    const evening = await look(page);
    // Rooms with windows trade daylight for warm lamps. Without a window, the lamps are turned up.
    const change = room === 'common-bath' ? evening.light - day.light : evening.warmth - day.warmth;
    assert.ok(change > 3, `${room} hardly changes: ${change.toFixed(1)}`);
    assert.ok(evening.light > 30, `${room} is lit`);
    assert.equal(await page.run('document.querySelector("[aria-pressed=true]").textContent'), 'Evening');
  }
});

test('the guided tour plays, pauses, skips and hands over to walking', async () => {
  const { page } = at;
  await at.go(`/homes/0603/tour${TEST}`);
  assert.equal(await heading(page), 'Entrance foyer');
  await page.press('button', 'Next stop');
  await page.until('document.querySelector("h1").textContent === "Living room" && !/On the way/.test(document.body.innerText)', TOUR_SECONDS_LIMIT);
  await page.press('button', 'Play');
  await page.until('document.querySelector("[aria-label=Pause]")');
  await page.until('/On the way/.test(document.body.innerText)', TOUR_SECONDS_LIMIT);
  await page.press('button', 'Pause');
  const held = await rest(page);
  await wait(600);
  assert.deepEqual(await where(page), held, 'stands still while paused');
  await page.press('button', 'Stops');
  const stops = await names(page, 'Stops');
  assert.equal(stops.length, 9);
  await page.key('Escape');
  for (const stop of stops) {
    await choose(page, 'Stops', stop);
    await page.until(`document.querySelector('h1').textContent === ${JSON.stringify(stop.slice(3))}`);
    await shown(page);
  }
  await page.press('a', 'Explore from here');
  await page.until('/inside/.test(location.pathname)');
  await page.until('document.querySelector("[aria-label=\\"Look left\\"]")');
});

test('nothing went wrong behind the scenes', () => assert.deepEqual(problems(at.page), []));
