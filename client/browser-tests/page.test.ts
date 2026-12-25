import assert from 'node:assert/strict';
import { test } from 'node:test';
import { focused, look, open, problems, scrollHero, shown, visit } from './app.ts';
import { DEVICES, wait } from './chrome.ts';
import { installMeter, type Memory, type Reading } from './meter.ts';

const at = visit({ ...DEVICES.desktop, dpr: 1 }, (page) => page.onLoad(`(${installMeter})()`));
const drawn = async () => (await at.page.run<Reading>('meter.read(500)')).calls;
const bottom = () => at.page.run('window.scrollTo(0, document.documentElement.scrollHeight)');
const topOf = (id: string) => at.page.run<number>(`document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top`);

test('visitors see nothing of what is not built yet', async () => {
  const { page } = at;
  await at.go('/');
  assert.doesNotMatch(await page.run<string>('document.body.textContent'), /not built|milestone/i);
  const dead = await page.run<string[]>('[...document.querySelectorAll("a[href*=\\"#\\"]")].filter((a) => !document.getElementById(a.hash.slice(1))).map((a) => a.textContent)');
  assert.deepEqual(dead, [], 'links to sections that are not there');
  assert.equal(await page.run('document.querySelector("meta[name=robots]")'), null);
});

test('drawing stops while the 3D view is covered, and goes on when it is seen again', async () => {
  const { page } = at;
  await at.go('/?sections=all');
  assert.ok((await drawn()) > 20);
  // Sections of words above and below it too.
  await page.run('document.getElementById("enquire").scrollIntoView()');
  await wait(700);
  assert.equal(await drawn(), 0);
  await scrollHero(page, 0.5);
  await wait(900);
  assert.ok((await drawn()) > 20);
  assert.ok((await look(page)).detail > 25, 'the building is back in the picture');
});

test('the footer leads to the homes, Back returns to the page, and the name leads to the top', async () => {
  const { page } = at;
  await at.go('/');
  await bottom();
  await wait(500);
  await page.press('footer a', 'Choose a home');
  await page.until('location.pathname === "/homes" && window.scrollY === 0');
  await wait(400);
  await shown(page);
  await page.run('history.back()');
  await page.until('location.pathname === "/"');
  await shown(page);
  await bottom();
  await page.press('header a', 'Oriel');
  await page.until('window.scrollY === 0');
});

test('one 3D view serves every section, without taking more memory', async () => {
  const { page } = at;
  await at.go('/?sections=all');
  await wait(1500);
  const before = await page.run<Memory>('meter.memory()');
  const pictures = [];
  for (const id of ['light', 'building', 'neighbourhood']) {
    await page.run(`document.getElementById(${JSON.stringify(id)}).scrollIntoView()`);
    await wait(900);
    assert.ok((await drawn()) > 20, id);
    pictures.push(await look(page));
  }
  assert.ok(pictures.every((p) => p.detail > 25));
  await scrollHero(page, 0);
  await wait(1200);
  const after = await page.run<Memory>('meter.memory()');
  assert.equal(await page.run('document.querySelectorAll("canvas").length'), 1);
  assert.equal(after.contexts, 1);
  const total = (m: Memory) => m.texturesMB + m.targetsMB + m.buffersMB;
  assert.ok(Math.abs(total(after) - total(before)) < 1, `${total(before)} MB before, ${total(after)} MB after`);
});

test('an address with a section opens there, even where the 3D view is covered', async () => {
  const { page } = at;
  // From another address, so that the page really loads.
  await page.send('Page.navigate', { url: 'about:blank' });
  await wait(200);
  await at.go('/?sections=all#about');
  assert.ok(Math.abs(await topOf('about')) < 2);
  assert.equal(await focused(page), 'about-title');
  // And from another page.
  await page.press('header a', 'Homes');
  await page.until('location.pathname === "/homes"');
  await wait(400);
  await shown(page);
  await page.press('header a', 'Neighbourhood');
  await page.until('location.hash === "#neighbourhood"');
  await wait(400);
  await shown(page);
  assert.ok(Math.abs(await topOf('neighbourhood')) < 2);
});

test('losing the graphics context leaves the reader where they are', async () => {
  const { page } = at;
  await wait(500);
  const here = await page.run<number>('window.scrollY');
  await page.run('(window.lost = document.querySelector("canvas").getContext("webgl2").getExtension("WEBGL_lose_context")).loseContext()');
  await page.until('/3D view is paused/.test(document.body.innerText)');
  await wait(400);
  await page.run('window.lost.restoreContext()');
  await page.until('!/3D view is paused/.test(document.body.innerText)', 30_000);
  await shown(page);
  assert.equal(await page.run('window.scrollY'), here);
});

test('on a narrow screen the menu works from the keyboard', async () => {
  const { page } = at;
  await page.become({ ...DEVICES.desktop, width: 600, height: 800, dpr: 1 });
  await open(page, `${await page.run<string>('location.origin')}/?sections=all`);
  await page.run('[...document.querySelectorAll("header button")].find((b) => b.textContent === "Menu").focus()');
  await page.key('Enter');
  await page.until('document.querySelector("header ul[id]")');
  await page.key('Tab');
  assert.equal(await focused(page), 'Homes');
  await page.key('Escape');
  await page.until('!document.querySelector("header ul[id]")');
  assert.equal(await focused(page), 'Menu', 'Escape goes back to the button');
  await page.key('Enter');
  await page.until('document.querySelector("header ul[id]")');
  for (let i = 0; i < 6; i++) await page.key('Tab');
  await page.until('!document.querySelector("header ul[id]")');
  assert.equal(await focused(page), 'Placeholder model', 'tabbing on closes it');
});

test('nothing went wrong behind the scenes', () => assert.deepEqual(problems(at.page).filter((p) => !/Context Lost/i.test(p)), []));
