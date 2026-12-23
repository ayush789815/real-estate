import assert from 'node:assert/strict';
import { test } from 'node:test';
import { focused, heading, look, path, problems, shown, visit } from './app.ts';
import { DEVICES, wait } from './chrome.ts';

const at = visit({ ...DEVICES.desktop, dpr: 1 });

test('the hero loads, and scrolling takes it through the day', async () => {
  const { page } = at;
  await at.go('/');
  assert.equal(await heading(page), 'Oriel');
  const time = () => page.run<string>('document.querySelector("input[type=range]").getAttribute("aria-valuetext")');
  const morning = await time();
  assert.match(morning, /early light/);
  await page.run('window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.5)');
  await page.until('!/early/.test(document.querySelector("input[type=range]").getAttribute("aria-valuetext"))');
  await wait(1500);
  const noon = await look(page);
  await page.run('window.scrollTo(0, document.documentElement.scrollHeight)');
  await page.until('/after sunset/.test(document.querySelector("input[type=range]").getAttribute("aria-valuetext"))');
  await wait(1500);
  const evening = await look(page);
  assert.ok(noon.detail > 25 && evening.detail > 20, 'the building is in the picture');
  assert.ok(evening.light < noon.light, 'and darker after sunset');
});

test('the time slider works from the keyboard', async () => {
  const { page } = at;
  await page.run('document.querySelector("input[type=range]").focus()');
  await page.key('Home');
  await page.until('/early light/.test(document.querySelector("input[type=range]").getAttribute("aria-valuetext"))');
  await page.key('End');
  await page.until('/after sunset/.test(document.querySelector("input[type=range]").getAttribute("aria-valuetext"))');
});

test('the explorer opens from the menu, then a floor, then a home, and Back undoes each', async () => {
  const { page } = at;
  await page.press('header a', 'Homes');
  await page.until('location.pathname === "/homes"');
  await wait(400);
  await shown(page);
  assert.equal(await heading(page), 'Choose a home');
  const whole = await look(page);
  assert.ok(whole.detail > 25);
  await page.press('nav[aria-label=Floors] a', 'Floor 6, 2 of 3 homes available');
  await page.until('document.querySelector("h1").textContent === "Floor 6"');
  await page.press('nav[aria-label=Floors] a', 'Home 0603, available');
  await page.until('document.querySelector("h1").textContent === "Home 0603"');
  assert.equal(await path(page), '/homes/0603');
  await page.run('history.back()');
  await page.until('document.querySelector("h1").textContent === "Floor 6"');
  await page.run('history.back()');
  await page.until('document.querySelector("h1").textContent === "Choose a home"');
});

test('a floor opens by clicking the building itself', async () => {
  const { page } = at;
  await wait(2000);
  const { x, y } = await page.run<{ x: number; y: number }>('(r => ({ x: r.x + r.width / 2, y: r.y + r.height * 0.5 }))(document.querySelector("canvas").getBoundingClientRect())');
  await page.pressAt(x, y);
  await page.until('/^Floor \\d+$/.test(document.querySelector("h1").textContent)');
  await wait(2200);
  // The labels in the view are buttons for the mouse.
  await page.press('canvas ~ div button, section button[tabindex="-1"]');
  await page.until('/^Home \\d{4}$/.test(document.querySelector("h1").textContent)');
});

test('every floor and home has an address that works', async () => {
  const { page } = at;
  await at.go('/homes');
  const floors = await page.run<string[]>('[...document.querySelectorAll("nav[aria-label=Floors] a")].map(a => a.getAttribute("href"))');
  assert.equal(floors.length, 12);
  let homes = 0;
  for (const floor of floors) {
    await page.run((href: string) => document.querySelector<HTMLElement>(`nav[aria-label=Floors] a[href="${href}"]`)!.click(), floor);
    await page.until(`location.pathname === ${JSON.stringify(floor)} && document.querySelector('h1').textContent.startsWith('Floor ')`);
    const links = await page.run<string[]>('[...document.querySelectorAll("nav[aria-label=Floors] a[href^=\\"/homes/0\\"], nav[aria-label=Floors] a[href^=\\"/homes/1\\"]")].map(a => a.getAttribute("href"))');
    homes += links.length;
    for (const home of links) {
      await page.run((href: string) => document.querySelector<HTMLElement>(`nav[aria-label=Floors] a[href="${href}"]`)!.click(), home);
      await page.until(`document.querySelector('h1').textContent === 'Home ' + ${JSON.stringify(home.slice(-4))}`);
    }
  }
  assert.equal(homes, 34);
});

test('turning, moving closer and separating the floors change the picture', async () => {
  const { page } = at;
  await at.go('/homes');
  await wait(1500);
  const picture = async () => (await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 40, clip: { x: 0, y: 100, width: 900, height: 600, scale: 0.2 } })).data as string;
  for (const name of ['Turn left', 'Turn right', 'Move closer', 'Move back', 'Separate the floors']) {
    const before = await picture();
    await page.press('button', name);
    await wait(900);
    assert.notEqual(await picture(), before, name);
  }
  assert.equal(await page.run('document.querySelector("button[aria-pressed]").getAttribute("aria-pressed")'), 'true');
});

test('visitors see no way inside while the rooms are only for testing', async () => {
  const { page } = at;
  await at.go('/homes/0603');
  assert.equal(await page.run('document.querySelector("#enter-home")'), null);
  for (const address of ['/homes/0603/inside', '/homes/0603/tour/kitchen', '/homes/9999', '/nowhere']) {
    await at.go(address);
    assert.match(await heading(page), /no page at this address/, address);
  }
});

test('nothing went wrong behind the scenes', async () => {
  assert.deepEqual(problems(at.page), []);
  assert.notEqual(await focused(at.page), '');
});
