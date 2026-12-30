import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEST, changed, focused, heading, look, problems, region, scrollSection, shown, visit } from './app.ts';
import { DEVICES, wait } from './chrome.ts';
import { installMeter, type Memory } from './meter.ts';

const at = visit({ ...DEVICES.desktop, dpr: 1 }, (page) => page.onLoad(`(${installMeter})()`));
/** The sky above the building's roof, and the right of the view. */
const sky = () => region(at.page, { left: 1000, top: 100, width: 300, height: 160 });
const view = () => region(at.page, { left: 560, top: 120, width: 760, height: 640 });
const fetched = (file: string) => at.page.run<number>((f: string) => performance.getEntriesByType('resource').filter((r) => r.name.endsWith(f)).length, file);

test('the model that comes apart is fetched only when someone gets near', async () => {
  const { page } = at;
  await at.go('/');
  await wait(1500);
  assert.equal(await fetched('tower.explorer.glb'), 0, 'not for the hero');
  await page.run('document.getElementById("every-home").scrollIntoView()');
  await page.until('performance.getEntriesByType("resource").some((r) => r.name.endsWith("tower.explorer.glb"))');
  await wait(2500);
});

test('scrolling takes the building apart and puts it together again', async () => {
  const { page } = at;
  await scrollSection(page, 'building', 0.002);
  const whole = await view();
  await scrollSection(page, 'building', 0.2);
  const apart = await view();
  const between = await sky();
  assert.ok(changed(whole, apart) > 12, 'it looks different');
  assert.ok((await look(page)).detail > 40);
  await scrollSection(page, 'building', 0.002);
  // The camera slows down towards the end of its way back.
  await wait(3500);
  const back = changed(whole, await view());
  console.log(`apart ${changed(whole, apart).toFixed(1)}, and back ${back.toFixed(2)} of 255`);
  assert.ok(back < 1.5, 'and on the way back it is as it was');
  assert.ok(changed(between, await sky()) > 3);
});

test('then the camera goes to the bays, the corner and the top', async () => {
  const { page } = at;
  const views: Buffer[] = [];
  for (const progress of [0.4, 0.68, 0.95]) {
    await scrollSection(page, 'building', progress);
    views.push(await view());
    assert.ok((await look(page)).detail > 30, String(progress));
  }
  assert.ok(changed(views[0], views[1]) > 15 && changed(views[1], views[2]) > 15);
});

test('in the shared places it is evening, and the camera rests', async () => {
  const { page } = at;
  const day = await look(page);
  await scrollSection(page, 'shared', 0.6);
  assert.ok((await look(page)).light < day.light - 10);
  const early = await view();
  await scrollSection(page, 'shared', 0.75);
  const moved = changed(early, await view());
  console.log(`at rest ${moved.toFixed(2)} of 255`);
  assert.ok(moved < 3);
});

test('all of it takes little more memory than the hero', async () => {
  const { page } = at;
  const total = (m: Memory) => m.texturesMB + m.targetsMB + m.buffersMB;
  const after = await page.run<Memory>('meter.memory()');
  await at.go('/');
  await wait(1500);
  const hero = await page.run<Memory>('meter.memory()');
  console.log(`hero ${total(hero).toFixed(1)} MB, with the storeys ${total(after).toFixed(1)} MB`);
  assert.ok(total(after) < total(hero) * 1.1);
});

test('without the second model the building stays whole and the page goes on', async () => {
  const { page } = at;
  await page.send('Network.setBlockedURLs', { urls: ['*tower.explorer.glb'] });
  await page.send('Network.setCacheDisabled', { cacheDisabled: true });
  await at.go('/#building');
  await wait(2500);
  await scrollSection(page, 'building', 0.2);
  assert.ok((await look(page)).detail > 35, 'the building is there');
  assert.equal(await page.run('/didn’t load/.test(document.body.innerText)'), false);
  await page.send('Network.setBlockedURLs', { urls: [] });
  await page.send('Network.setCacheDisabled', { cacheDisabled: false });
  // These problems were asked for.
  page.problems.length = 0;
});

test('visitors see no way inside; with the test rooms there is one, and it says what they are', async () => {
  const { page } = at;
  await at.go('/');
  assert.equal(await page.run('document.getElementById("inside")'), null);
  assert.equal(await page.run('/Explore apartment|test rooms/i.test(document.querySelector("main").innerText)'), false);
  await at.go(`/${TEST}#inside`);
  assert.equal(await focused(page), 'inside-title');
  assert.match(await page.run<string>('document.getElementById("inside").innerText'), /grey test rooms, not the finished interior/);
  await page.press('#inside a', 'Explore apartment');
  await page.until('location.pathname === "/homes/0603/inside"');
  await wait(400);
  await shown(page);
  assert.equal(await heading(page), 'Entrance foyer');
});

test('the menu leads to the building and to About, from the explorer too', async () => {
  const { page } = at;
  await at.go('/homes');
  await page.press('header a', 'Building');
  await page.until('location.hash === "#building" && document.activeElement.id === "building-title"');
  await wait(400);
  await shown(page);
  await page.press('header a', 'About');
  await page.until('document.activeElement.id === "about-title"');
  assert.match(await page.run<string>('document.getElementById("about").innerText'), /Sample text/);
});

test('nothing went wrong behind the scenes', () => assert.deepEqual(problems(at.page), []));
