import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { TEST, changed, choose, focused, open, problems, region, rest, scrollHero, scrollLight, scrollSection, visit } from './app.ts';
import { DEVICES, wait, type Device, type Page } from './chrome.ts';

/**
 * Checks what can be checked by machine: names, headings, contrast, focus,
 * target sizes, zoom and reduced motion. It doesn't replace trying a screen reader.
 */
const at = visit({ ...DEVICES.desktop, width: 1280, height: 800, dpr: 1 });

interface Node {
  ignored: boolean;
  role?: { value: string };
  name?: { value: string };
  properties?: { name: string; value: { value: unknown } }[];
}

/** Every screen, and how to get there. */
const SCREENS: [string, string, ((page: Page) => Promise<void>)?][] = [
  ['the hero', '/'],
  ['the hero at noon', '/', async (page) => {
    await scrollHero(page, 0.36);
    await wait(1800);
  }],
  ['the hero after sunset', '/', async (page) => {
    await scrollHero(page, 1);
    await wait(1800);
  }],
  ['a home for the morning', '/', (page) => scrollLight(page, 0.3)],
  ['a home for the evening', '/', (page) => scrollLight(page, 0.95)],
  ['every home', '/#every-home', async (page) => {
    await page.press('button', 'Morning sun');
    await wait(400);
  }],
  ['the building taken apart', '/', (page) => scrollSection(page, 'building', 0.2)],
  ['its top floors', '/', (page) => scrollSection(page, 'building', 0.95)],
  ['the shared places', '/', (page) => scrollSection(page, 'shared', 0.7)],
  ['about', '/#about'],
  ['the way into the show home', `/${TEST}#inside`],
  ['the page of a home', '/homes/0603/details'],
  ['its sun hours', '/homes/0603/details', async (page) => {
    await page.run('document.getElementById("sun-title").scrollIntoView({ block: "center" })');
    await wait(600);
  }],
  ['its floor plan', '/homes/0603/details', async (page) => {
    await page.run('document.getElementById("plan-title").scrollIntoView({ block: "center" })');
    await wait(600);
  }],
  ['the footer', '/', async (page) => {
    await page.run('window.scrollTo(0, document.documentElement.scrollHeight)');
    await wait(900);
  }],
  ['the full menu', '/?sections=all'],
  ['the explorer', '/homes'],
  ['a floor', '/homes/floor-6'],
  ['a home', `/homes/0603${TEST}`],
  ['a room', `/homes/0603/inside/living${TEST}`],
  ['the room list', `/homes/0603/inside/living${TEST}`, (page) => page.press('button', 'Rooms')],
  ['an item', `/homes/0603/inside/kitchen${TEST}`, async (page) => {
    await choose(page, 'Details', 'Kitchen island');
    await rest(page);
  }],
  ['the tour', `/homes/0603/tour/master${TEST}`],
  ['no page', '/nowhere'],
];

/** Controls without a name, or a page without one clear heading. */
async function namesOf(page: Page): Promise<string[]> {
  const { nodes } = (await page.send('Accessibility.getFullAXTree')) as unknown as { nodes: Node[] };
  const seen = nodes.filter((n) => !n.ignored);
  const role = (n: Node) => n.role?.value ?? '';
  const faults = seen.filter((n) => ['button', 'link', 'slider', 'navigation', 'dialog', 'img'].includes(role(n)) && !n.name?.value.trim()).map((n) => `a ${role(n)} without a name`);
  const top = seen.filter((n) => role(n) === 'heading' && n.properties?.some((p) => p.name === 'level' && p.value.value === 1));
  if (top.length !== 1) faults.push(`${top.length} main headings`);
  for (const landmark of ['main', 'banner']) if (!seen.some((n) => role(n) === landmark) && (landmark === 'main' || !seen.some((n) => /no page/.test(n.name?.value ?? '')))) faults.push(`no ${landmark}`);
  const lists = seen.filter((n) => role(n) === 'navigation').map((n) => n.name!.value);
  if (new Set(lists).size !== lists.length) faults.push('two navigations with the same name');
  return faults;
}

const luminance = ([r, g, b]: number[]) => {
  const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
};
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Text against what is really behind it, picture included: the picture is taken with the text made invisible. */
async function contrastOf(page: Page): Promise<string[]> {
  const texts = await page.run(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const found: { text: string; color: number[]; large: boolean; x: number; y: number; width: number; height: number }[] = [];
    const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
    /** Words on their way under the menu aren't meant to be read there. */
    const menu = [...document.querySelectorAll('header nav, header button')].map((e) => e.getBoundingClientRect());
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement!;
      const text = node.textContent!.trim();
      if (!text || element.closest('.sr-only, script, style')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      if (r.width < 2 || y < 0 || y > innerHeight || x < 0 || x > innerWidth) continue;
      if (!element.closest('header') && menu.some((m) => r.left < m.right && r.right > m.left && r.top < m.bottom && r.bottom > m.top)) continue;
      const style = getComputedStyle(element);
      let opacity = 1;
      for (let e: Element | null = element; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      const top = document.elementsFromPoint(x, y).find((e) => getComputedStyle(e).pointerEvents !== 'none');
      if (opacity < 0.5 || style.visibility === 'hidden' || (top && top.closest('header, nav, section') && !top.contains(element) && !element.contains(top) && top.tagName !== 'CANVAS' && getComputedStyle(element).pointerEvents !== 'none')) continue;
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = element.closest('svg') ? style.fill : style.color;
      canvas.fillRect(0, 0, 1, 1);
      const [red, green, blue] = canvas.getImageData(0, 0, 1, 1).data;
      const size = parseFloat(style.fontSize);
      found.push({ text: text.slice(0, 40), color: [red, green, blue], large: size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700), x: r.x, y: r.y, width: r.width, height: r.height });
    }
    const hide = document.createElement('style');
    hide.id = 'hide-text';
    hide.textContent = '* { color: transparent !important; transition: none !important } svg text { fill: transparent !important } * { text-decoration-color: transparent !important }';
    document.head.append(hide);
    return found;
  });
  await wait(150);
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  await page.run('document.getElementById("hide-text").remove()');
  const { data: pixels, info } = await sharp(Buffer.from(data as string, 'base64')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const faults: string[] = [];
  for (const { text, color, large, x, y, width, height } of texts) {
    const own = luminance(color);
    const ratios: number[] = [];
    for (let py = Math.max(0, Math.floor(y)); py < Math.min(info.height, y + height); py += 2) {
      for (let px = Math.max(0, Math.floor(x)); px < Math.min(info.width, x + width); px += 2) {
        const i = (py * info.width + px) * 3;
        ratios.push(contrast(own, luminance([pixels[i], pixels[i + 1], pixels[i + 2]])));
      }
    }
    ratios.sort((a, b) => a - b);
    // The worst twentieth is a leaf or a railing here and there.
    const ratio = ratios[Math.floor(ratios.length * 0.05)];
    const needed = large ? 3 : 4.5;
    // The name of the building is its logotype, which may look as it likes.
    if (ratio < needed && text !== 'Oriel') faults.push(`“${text}” has ${ratio.toFixed(1)}:1 and needs ${needed}:1`);
  }
  return faults;
}

/** Things to press that are smaller than 24 pixels, links in running text aside. */
const smallTargets = (page: Page): Promise<string[]> =>
  page.run(() =>
    [...document.querySelectorAll<HTMLElement>('a, button, input')]
      .filter((e) => e.offsetParent && getComputedStyle(e).display !== 'inline')
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < 24 || r.height < 24))
      .map(({ e, r }) => `${e.textContent || e.getAttribute('aria-label')} is ${Math.round(r.width)} by ${Math.round(r.height)}`),
  );

for (const [name, path, prepare] of SCREENS) {
  test(`${name}: names, contrast and target sizes`, async () => {
    const { page } = at;
    await at.go(path);
    await wait(900);
    await prepare?.(page);
    const faults = { names: await namesOf(page), contrast: await contrastOf(page), targets: await smallTargets(page) };
    assert.deepEqual(faults, { names: [], contrast: [], targets: [] });
  });
}

for (const [name, path] of [['the homepage with the full menu', '/?sections=all'], ['the page of a home', '/homes/0603/details'], ['a floor', '/homes/floor-6'], ['a room', `/homes/0603/inside/living${TEST}`], ['the tour', `/homes/0603/tour/master${TEST}`]] as const) {
  for (const device of [undefined, { ...DEVICES.smallPhone, dpr: 1, touch: false }] as (Device | undefined)[]) {
    test(`${name}${device ? ' on a small screen' : ''}: the Tab key reaches everything, and it shows where it is`, async () => {
      const { page } = at;
      const usual = page.device;
      if (device) await page.become(device);
      await at.go(path);
      await wait(600);
      await page.run('document.activeElement.blur()');
      const expected = await page.run<number>('[...document.querySelectorAll("a, button, input")].filter((e) => e.offsetParent && e.tabIndex >= 0 && !e.closest("[inert]")).length');
      const reached = new Set<string>();
      const faults: string[] = [];
      for (let i = 0; i < expected; i++) {
        await page.key('Tab', 5);
        const now = await page.run(() => {
          const e = document.activeElement as HTMLElement;
          if (e === document.body) return null;
          const r = e.getBoundingClientRect();
          const box = e.closest('.has-\\[\\:focus-visible\\]\\:outline-2') ?? e;
          const style = getComputedStyle(box);
          const points = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5]].map(([a, b]) => document.elementFromPoint(r.x + r.width * a, r.y + r.height * b));
          return {
            name: `${e.tagName} ${e.getAttribute('aria-label') || e.textContent!.trim()} ${[...document.querySelectorAll('a, button, input')].indexOf(e)}`,
            outlined: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
            visible: points.some((p) => p && (e.contains(p) || p.contains(e))),
          };
        });
        if (!now) continue;
        reached.add(now.name);
        if (!now.outlined) faults.push(`${now.name}: no outline`);
        if (!now.visible) faults.push(`${now.name}: hidden behind something`);
      }
      if (device) await page.become(usual);
      assert.deepEqual(faults, []);
      assert.ok(reached.size >= expected - 1, `reached ${reached.size} of ${expected}`);
    });
  }
}

test('everything indoors can be done from the keyboard alone', async () => {
  const { page } = at;
  await at.go(`/homes/0603${TEST}`);
  await page.run('document.querySelector("#enter-home").focus()');
  await page.key('Enter');
  await page.until('document.querySelector("#room-name") && !document.querySelector(".fixed.bg-water")');
  assert.equal(await focused(page), 'room-name');
  const tabTo = async (name: string) => {
    for (let i = 0; i < 40; i++) {
      if ((await focused(page)) === name) return;
      await page.key('Tab', 5);
    }
    assert.fail(`Tab never reaches ${name}`);
  };
  await tabTo('Rooms');
  await page.key('Enter');
  await tabTo('Kitchen');
  await page.key('Enter');
  await page.until('document.querySelector("h1").textContent === "Kitchen" && !document.querySelector(".fixed.bg-water")');
  await tabTo('Details');
  await page.key('Enter');
  await tabTo('Refrigerator');
  await page.key('Enter');
  await page.until('document.querySelector("#item-name")');
  assert.equal(await focused(page), 'item-name');
  await page.key('Escape');
  await page.until('!document.querySelector("#item-name")');
  assert.equal(await focused(page), 'Details');
  await tabTo('Evening');
  await page.key(' ');
  await page.until('document.querySelector("[aria-pressed=true]").textContent === "Evening"');
  await tabTo('Guided tour');
  await page.key('Enter');
  await page.until('/tour/.test(location.pathname)');
  await tabTo('Pause');
  await page.key('Enter');
  await page.until('document.querySelector("[aria-label=Play]")');
});

test('text can be twice as large without anything getting lost', async () => {
  const { page } = at;
  const usual = page.device;
  // Zooming to 200% is the same as half the window at twice the pixels.
  await page.become({ ...DEVICES.desktop, width: 640, height: 400, dpr: 2 });
  for (const path of ['/?sections=all', '/homes/0603/details', '/homes/floor-6', `/homes/0603/inside/kitchen${TEST}`, `/homes/0603/tour/kitchen${TEST}`]) {
    await at.go(path);
    const lost = await page.run(() =>
      [...document.querySelectorAll<HTMLElement>('header a, header button, section button:not([tabindex="-1"]), section a, footer a')]
        .filter((e) => e.offsetParent)
        .map((e) => ({ e, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.left < 0 || r.right > innerWidth + 1)
        .map(({ e }) => e.textContent || e.getAttribute('aria-label')),
    );
    assert.deepEqual(lost, [], path);
  }
  await page.become(usual);
});

test('with reduced motion the homepage cuts from home to home', async () => {
  const { page } = at;
  const usual = page.device;
  await page.become({ ...usual, reducedMotion: true });
  await at.go('/');
  const view = async (progress: number) => {
    await scrollLight(page, progress);
    return region(page, { left: 700, top: 120, width: 560, height: 640 });
  };
  const [early, late, next] = [await view(0.32), await view(0.38), await view(0.6)];
  assert.equal(changed(early, late), 0, 'nothing moves while one home is shown');
  assert.ok(changed(late, next) > 10, 'and the next one has a view of its own');
  await page.become(usual);
});

test('with reduced motion the view jumps instead of travelling', async () => {
  const { page } = at;
  const usual = page.device;
  await page.become({ ...usual, reducedMotion: true });
  await at.go(`/homes/0603/inside/master${TEST}`);
  const places = async (act: () => Promise<void>) => {
    await page.run('window.seen = new Set(); (function f() { if (!window.seen) return; window.seen.add(document.querySelector("path.fill-water")?.getAttribute("transform")); requestAnimationFrame(f); })()');
    await act();
    await wait(1200);
    return page.run<number>('(n => (window.seen = null, n))(window.seen.size)');
  };
  assert.ok((await places(() => page.press('button', 'Look left'))) <= 3, 'looking');
  assert.ok((await places(() => choose(page, 'Details', 'King bed'))) <= 3, 'turning to an item');
  await open(page, (await page.run<string>('location.origin')) + `/homes/0603/tour${TEST}`);
  assert.equal(await page.run('document.querySelector("[aria-label=Play]")'), null, 'no tour that moves by itself');
  await page.press('button', 'Next stop');
  await page.until('document.querySelector("h1").textContent === "Living room" && !document.querySelector(".fixed.bg-water")');
  await page.become(usual);
});

test('nothing went wrong behind the scenes', () => assert.deepEqual(problems(at.page), []));
