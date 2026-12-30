import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { TEST, TOUR_SECONDS_LIMIT, choose, heading, itemName, problems, rest, scrollLight, scrollSection, shown, visit, where } from './app.ts';
import { wait, type Device } from './chrome.ts';

/** A visit with fingers only. */
export function testPhone(device: Device, turned: Device): void {
  const at = visit(device);
  /** Nothing to press or read sticks out at the sides. */
  const fits = async (what: string) => {
    const wide = await at.page.run<string[]>(() => {
      if (document.documentElement.scrollWidth > innerWidth) return ['the page scrolls sideways'];
      return [...document.querySelectorAll<HTMLElement>('header a, header button, h1, footer a, section a, section button:not([tabindex="-1"])')]
        .filter((e) => e.offsetParent && !e.classList.contains('sr-only'))
        .map((e) => ({ e, r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && (r.left < 0 || r.right > innerWidth + 0.5))
        .map(({ e }) => e.textContent || e.getAttribute('aria-label')!);
    });
    assert.deepEqual(wide, [], `${what} on a ${at.page.device.name}`);
  };

  const isFolded = () => at.page.run<boolean>('[...document.querySelectorAll("header button")].some((b) => b.textContent === "Menu" && b.offsetParent)');
  /** Follows a link in the menu, which narrow screens fold away behind a button. */
  const followMenu = async (name: string) => {
    if (await isFolded()) {
      await at.page.press('header button', 'Menu');
      await at.page.until('document.querySelector("header ul[id]")');
      await wait(300);
      return at.page.press('header ul[id] a', name);
    }
    return at.page.press('header a', name);
  };

  test(`${device.name}: from the hero to a home by touch`, async () => {
    const { page } = at;
    await at.go('/');
    await fits('the hero');
    await page.drag([device.width / 2, device.height * 0.8], [device.width / 2, device.height * 0.2], 250);
    await page.until('window.scrollY > 50');
    await page.run('window.scrollTo(0, document.documentElement.scrollHeight)');
    await wait(500);
    await page.press('footer a', 'Back to the top');
    await page.until('window.scrollY === 0');
    await followMenu('Homes');
    await page.until('location.pathname === "/homes"');
    await wait(400);
    await shown(page);
    await fits('the explorer');
    await page.press('nav[aria-label=Floors] a', 'Floor 6, 2 of 3 homes available');
    await page.until('document.querySelector("h1").textContent === "Floor 6"');
    await wait(2200);
    await fits('a floor');
    // One of the labels in the 3D view.
    await page.press('section button[tabindex="-1"]');
    await page.until('/^Home /.test(document.querySelector("h1").textContent)');
    await fits('a home');
  });

  test(`${device.name}: homes by their light, every home, and the page of one`, async () => {
    const { page } = at;
    await at.go('/');
    for (const [progress, id] of [[0.3, '0603'], [0.6, '1002'], [0.95, '1101']] as const) {
      await scrollLight(page, progress);
      await fits(`home ${id}`);
      const link = await page.run<{ top: number; bottom: number }>((h: string) => (({ top, bottom }) => ({ top, bottom }))(document.querySelector(`#light a[href="/homes/${h}/details"]`)!.getBoundingClientRect()), id);
      assert.ok(link.top > 0 && link.bottom <= device.height, `the way to ${id} is on screen`);
    }
    for (const [section, progress] of [['building', 0.15], ['building', 0.4], ['building', 0.68], ['building', 0.95], ['shared', 0.8]] as const) {
      await scrollSection(page, section, progress);
      await fits(`${section} at ${progress}`);
      const words = await page.run<{ top: number; bottom: number }>((id: string) => {
        const boxes = [...document.querySelectorAll(`#${id} .sticky`)].map((e) => e.getBoundingClientRect());
        const { top, bottom } = boxes.sort((a, b) => Math.abs(innerHeight - a.bottom) - Math.abs(innerHeight - b.bottom))[0];
        return { top, bottom };
      }, section);
      const menu = await page.run<number>('document.querySelector("header nav").getBoundingClientRect().bottom');
      assert.ok(words.top > menu && words.bottom <= device.height, `the words about ${section} at ${progress} are all on screen, from ${words.top} to ${words.bottom}`);
    }
    await page.run('document.getElementById("about").scrollIntoView()');
    await fits('about');
    await page.run('document.getElementById("every-home").scrollIntoView()');
    await fits('every home');
    await page.press('button', 'Evening sun');
    await page.until('/7 of 12 homes with evening sun/.test(document.querySelector("#every-home [role=status]").textContent)');
    await scrollLight(page, 0.3);
    await page.press('#light a', 'See home 0603');
    await page.until('location.pathname === "/homes/0603/details"');
    await wait(400);
    await shown(page);
    await fits('the page of a home');
    // A finger moving up the view scrolls the page rather than getting stuck in it.
    await page.drag([device.width * 0.6, device.height * 0.5], [device.width * 0.6, device.height * 0.15], 250);
    await page.until('window.scrollY > 40');
  });

  test(`${device.name}: the full menu fits and leads to a section`, async () => {
    const { page } = at;
    await at.go('/?sections=all');
    // Behind a button on narrow screens, in a row where there is room.
    const folded = await isFolded();
    assert.equal(folded, device.width < 700);
    const list = folded ? 'header ul[id]' : 'header ul';
    const unfold = async () => {
      await page.press('header button', 'Menu');
      await page.until('document.querySelector("header ul[id]")');
      await wait(300);
    };
    if (folded) {
      await unfold();
      // A touch elsewhere closes it.
      await page.pressAt(device.width - 12, device.height * 0.5);
      await page.until('!document.querySelector("header ul[id]")');
      await unfold();
    }
    await fits('the menu');
    const cut = await page.run<string[]>((l: string) => [...document.querySelectorAll(`${l} a`)].filter((e) => e.getBoundingClientRect().bottom > innerHeight).map((e) => e.textContent!), list);
    assert.deepEqual(cut, [], 'all of it can be seen');
    await page.press(`${list} a`, 'Neighbourhood');
    await page.until('location.hash === "#neighbourhood" && !document.querySelector("header ul[id]")');
    await page.until('Math.abs(document.querySelector("#neighbourhood").getBoundingClientRect().top) < 2');
  });

  test(`${device.name}: walks to where the floor is tapped`, async () => {
    const { page } = at;
    await at.go(`/homes/0603/inside${TEST}`);
    const start = await rest(page);
    await page.pressAt(device.width * 0.52, device.height * (device.width > device.height ? 0.57 : 0.56));
    const there = await rest(page);
    assert.ok(Math.hypot(there.x - start.x, there.z - start.z) > 0.4, 'walked to the tap');
  });

  test(`${device.name}: lists, panels and the light fit and work`, async () => {
    const { page } = at;
    await choose(page, 'Rooms', 'Kitchen');
    await page.until('document.querySelector("h1").textContent === "Kitchen"');
    await shown(page);
    await choose(page, 'Details', 'Kitchen island');
    await page.until('document.querySelector("#item-name")');
    await fits('an item');
    const share = await page.run<number>('document.querySelector("section[aria-labelledby=item-name]").getBoundingClientRect().height / innerHeight');
    assert.ok(share < 0.55, `the panel takes ${(share * 100).toFixed()}% of the screen`);
    await page.press('button', 'Close');
    await page.until('!document.querySelector("#item-name")');
    assert.equal(await itemName(page), null);
    await page.press('button', 'Evening');
    await page.press('button', 'Look right');
    await page.press('header button', 'Test rooms');
    await page.until('document.querySelector("header button[aria-expanded=true]")');
    await fits('the notice');
    await page.press('header button', 'Test rooms');
  });

  test(`${device.name}: the guided tour by touch`, async () => {
    const { page } = at;
    await at.go(`/homes/0603/tour/dining${TEST}`);
    await fits('the tour');
    await page.press('button', 'Evening');
    await page.press('button', 'Next stop');
    await page.until('document.querySelector("h1").textContent === "Kitchen" && !/On the way/.test(document.body.innerText)', TOUR_SECONDS_LIMIT);
    await page.press('button', 'Play');
    await page.until('/On the way/.test(document.body.innerText)', TOUR_SECONDS_LIMIT);
    // A touch on the view stops it.
    await page.pressAt(device.width * 0.7, device.height * 0.25);
    await page.until('document.querySelector("[aria-label=Play]")');
    await choose(page, 'Stops', '5. Master bedroom');
    await page.until('document.querySelector("h1").textContent === "Master bedroom"');
    await fits('a stop');
  });

  // From here on no page is touched that was loaded after a touch with two fingers:
  // Chrome's simulation then leaves out the finger coming down, which real ones never do.
  test(`${device.name}: walks with the stick, looks with a finger, both at once`, async () => {
    const { page } = at;
    await at.go(`/homes/0603/inside/living${TEST}`);
    await fits('a room');
    const start = await rest(page);
    const stick = await page.find('.rounded-full.touch-none');
    const pushed = { x: stick.x, y: stick.y - 34, id: 1 };
    await page.touch('touchStart', [{ ...stick, id: 1 }]);
    await page.touch('touchMove', [pushed]);
    await wait(600);
    const walking = await where(page);
    assert.ok(Math.hypot(walking.x - start.x, walking.z - start.z) > 0.3, 'the stick walks');
    const eye = { x: device.width * 0.4, y: device.height * 0.3, id: 2 };
    await page.touch('touchStart', [pushed, eye]);
    for (let i = 1; i <= 8; i++) {
      await page.touch('touchMove', [pushed, { ...eye, x: eye.x - i * 10 }]);
      await wait(30);
    }
    await page.touch('touchEnd', []);
    const after = await rest(page);
    assert.ok(Math.abs(after.turn - start.turn) > 3, 'a second finger looks around meanwhile');
    await wait(400);
    assert.deepEqual(await where(page), after, 'letting go stops it');
    assert.ok(plan.rooms.some((r) => r.area.some(([x0, z0, x1, z1]) => after.x > x0 && after.x < x1 && after.z > z0 && after.z < z1)), 'still in the home');
  });

  test(`${device.name}: turning the phone keeps the visitor where they are`, async () => {
    const { page } = at;
    await at.go(`/homes/0603/inside/kitchen${TEST}`);
    const before = await rest(page);
    await page.become(turned);
    await wait(900);
    await fits('a room, after turning');
    const after = await rest(page);
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.05 && (await heading(page)) === 'Kitchen');
  });

  test(`${device.name}: nothing went wrong behind the scenes`, () => assert.deepEqual(problems(at.page), []));
}
