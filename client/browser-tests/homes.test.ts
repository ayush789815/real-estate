import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changed, heading, look, path, problems, region, scrollHero, scrollLight, shown, visit } from './app.ts';
import { DEVICES, wait } from './chrome.ts';
import { installMeter, type Memory, type Reading } from './meter.ts';

const at = visit({ ...DEVICES.desktop, dpr: 1 }, (page) => page.onLoad(`(${installMeter})()`));
const drawn = async () => (await at.page.run<Reading>('meter.read(400)')).calls;
/** The right of the view, clear of words and controls. */
const view = () => region(at.page, { left: 760, top: 130, width: 560, height: 420 });
/** Goes to another address inside the site, as a link would. */
const follow = (to: string) => at.page.run((href: string) => (history.pushState({}, '', href), dispatchEvent(new PopStateEvent('popstate', { state: {} }))), to);

test('the building is there when the page opens after dark', async () => {
  // A shadow map that was never drawn, because the sun was down, used to take the building with it.
  await at.go('/#light');
  await wait(1200);
  const { detail } = await look(at.page);
  assert.ok(detail > 58, `only ${detail.toFixed()} going on in the picture`);
});

test('the view travels on from the hero without a cut', async () => {
  const { page } = at;
  await at.go('/');
  await scrollHero(page, 1);
  await wait(2500);
  const height = 900;
  // The next section takes over as it crosses the middle of the screen.
  await page.run(`window.scrollBy(0, ${height * 0.49})`);
  await wait(500);
  const before = await view();
  await page.run(`window.scrollBy(0, ${height * 0.02})`);
  await wait(120);
  const after = await view();
  console.log(`across the seam ${changed(before, after).toFixed(1)} of 255`);
  assert.ok(changed(before, after) < 4, `${changed(before, after).toFixed(1)} of 255`);
});

test('three homes, each with its own view, hour and page', async () => {
  const { page } = at;
  await at.go('/');
  const views: Buffer[] = [];
  for (const [progress, id] of [[0.3, '0603'], [0.6, '1002'], [0.95, '1101']] as const) {
    await scrollLight(page, progress);
    assert.ok((await look(page)).detail > 40, id);
    views.push(await view());
  }
  const steps = [changed(views[0], views[1]), changed(views[1], views[2])];
  // Two moments of the same view differ by less than 1.
  assert.ok(steps.every((s) => s > 8), `the views differ by ${steps.map((s) => s.toFixed(1)).join(' and ')} of 255`);
  console.log(`the views differ by ${steps.map((s) => s.toFixed(1)).join(' and ')} of 255`);
  await page.press('#light a', 'See home 1101');
  await page.until('location.pathname === "/homes/1101/details"');
  await wait(400);
  await shown(page);
  assert.equal(await heading(page), 'Home 1101');
  assert.equal(await page.run('window.scrollY'), 0);
});

test('the drawing has every home once, and shows who gets the morning or the evening sun', async () => {
  const { page } = at;
  await at.go('/#every-home');
  const links = await page.run<string[]>('[...document.querySelectorAll("nav[aria-label=\\"Every home\\"] a")].map((a) => a.getAttribute("href"))');
  assert.equal(new Set(links).size, 12 + 34);
  const said = () => page.run<string>('document.querySelector("#every-home [role=status]").textContent');
  assert.equal(await said(), '19 of 34 homes are available.');
  await page.press('button', 'Morning sun');
  assert.equal(await said(), '6 of 12 homes with morning sun are available.');
  assert.equal(await page.run('document.querySelector("#every-home [aria-pressed=true]").textContent'), 'Morning sun');
  await page.press('button', 'Evening sun');
  assert.equal(await said(), '7 of 12 homes with evening sun are available.');
  await page.press('#every-home a', 'Home 0702, available');
  await page.until('location.pathname === "/homes/0702"');
  await wait(400);
  await shown(page);
  await page.press('a', 'View from the bay and sun hours');
  await page.until('location.pathname === "/homes/0702/details"');
  await wait(400);
  await shown(page);
  await page.press('a', 'See it in the building');
  await page.until('location.pathname === "/homes/0702"');
});

test('all thirty-four homes have a page with their own view, and only three a floor plan', async () => {
  const { page } = at;
  await at.go('/homes/0101/details');
  const plans: string[] = [];
  for (let floor = 1; floor <= 12; floor++) {
    for (let n = 1; n <= (floor > 10 ? 2 : 3); n++) {
      const id = `${String(floor).padStart(2, '0')}0${n}`;
      await follow(`/homes/${id}/details`);
      await page.until(`document.querySelector('h1').textContent === 'Home ${id}'`);
      await wait(150);
      assert.ok((await look(page)).detail > 30, `${id} has a view`);
      if (await page.run('!/There is no floor plan/.test(document.body.innerText)')) plans.push(id);
    }
  }
  assert.deepEqual(plans, ['0303', '0603', '0903']);
  assert.match(await page.run<string>('document.title'), /^Home 1202/);
});

test('from the bay the view turns, follows the time of day, and rests when it is out of sight', async () => {
  const { page } = at;
  await at.go('/homes/0603/details');
  await wait(1200);
  const ahead = await view();
  await page.press('button', 'Look right');
  await wait(900);
  const right = await view();
  assert.ok(changed(ahead, right) > 5, 'the button turns it');
  await page.drag([700, 300], [500, 300]);
  await wait(900);
  assert.ok(changed(right, await view()) > 3, 'dragging turns it');
  const day = await look(page);
  await page.run('document.querySelector("input[type=range]").focus()');
  await page.key('End');
  await wait(900);
  assert.ok((await look(page)).light < day.light - 15, 'the evening is darker');
  await page.run('window.scrollTo(0, document.documentElement.scrollHeight)');
  await wait(500);
  assert.equal(await drawn(), 0);
  assert.equal((await page.run<Memory>('meter.memory()')).contexts, 1);
});

test('homes that do not exist have no page', async () => {
  for (const wrong of ['/homes/0604/details', '/homes/floor-6/details', '/homes/0603/details/more']) {
    await at.page.goto((await at.page.run<string>('location.origin')) + wrong);
    assert.match(await heading(at.page), /no page/, wrong);
    assert.equal(await path(at.page), wrong);
  }
});

test('nothing went wrong behind the scenes', () => assert.deepEqual(problems(at.page), []));
