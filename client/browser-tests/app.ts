/** What a visitor sees and does, in the words of this site. Reads only what is on the page, so it works on the public build. */
import { after, before } from 'node:test';
import sharp from 'sharp';
import { Browser, wait, type Device, type Page } from './chrome.ts';
import { serve } from './serve.ts';

export const TEST = '?rooms=test';

/** A browser and the site for one file of tests. */
export function visit(device: Device, prepare?: (page: Page) => Promise<void>): { page: Page; go: (path: string) => Promise<void> } {
  const at = { page: null as unknown as Page, go: async (path: string) => open(at.page, url + path) };
  let url = '';
  let browser: Browser | undefined;
  let stop = () => {};
  before(async () => {
    const site = await serve();
    [url, stop] = [site.url, site.stop];
    browser = await Browser.start();
    at.page = await browser.page(device);
    await prepare?.(at.page);
  });
  after(async () => {
    await browser?.stop();
    stop();
  });
  return at;
}

const SHOWN = '!document.querySelector("[role=progressbar]") && !document.querySelector(".fixed.bg-water")';

export async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await shown(page);
}

/** Nothing is loading and nothing covers the view. A change that was just asked for gets a moment to begin. */
export async function shown(page: Page): Promise<void> {
  await wait(200);
  await page.until(SHOWN, 40_000);
}

/** Scrolls to a moment of the hero's day, 0 at its start and 1 at its end. The page goes on below it. */
export const scrollHero = (page: Page, progress: number): Promise<void> =>
  page.run((p: number) => {
    const hero = document.querySelector<HTMLElement>('section[aria-labelledby=hero-title]')!;
    window.scrollTo(0, hero.offsetTop + (hero.offsetHeight - innerHeight) * p);
  }, progress);

/** The same for another section over the 3D view, once the camera has settled. */
export async function scrollSection(page: Page, section: string, progress: number): Promise<void> {
  await page.run(
    (id: string, p: number) => {
      const element = document.getElementById(id)!;
      window.scrollTo(0, element.offsetTop + (element.offsetHeight - innerHeight) * p);
    },
    section,
    progress,
  );
  await wait(1800);
}
export const scrollLight = (page: Page, progress: number): Promise<void> => scrollSection(page, 'light', progress);

export const path = (page: Page): Promise<string> => page.run('location.pathname');
export const heading = (page: Page): Promise<string> => page.run('document.querySelector("h1")?.textContent ?? ""');
export const itemName = (page: Page): Promise<string | null> => page.run('document.querySelector("#item-name")?.textContent ?? null');
export const focused = (page: Page): Promise<string> =>
  page.run('(e => e === document.body ? "nothing" : e.id || e.getAttribute("aria-label") || e.textContent.trim())(document.activeElement)');

/** Where the visitor stands and which way they look, from the arrow on the floor plan. */
export function where(page: Page): Promise<{ x: number; z: number; turn: number }> {
  return page.run(() => {
    const [x, z, turn] = document.querySelector('path.fill-water')!.getAttribute('transform')!.match(/-?[\d.]+/g)!.map(Number);
    return { x, z, turn };
  });
}

/** Waits until the visitor has come to rest. */
export async function rest(page: Page): Promise<{ x: number; z: number; turn: number }> {
  let last = await where(page);
  for (let i = 0; i < 80; i++) {
    await wait(150);
    const now = await where(page);
    if (Math.hypot(now.x - last.x, now.z - last.z) < 0.003 && Math.abs(now.turn - last.turn) < 0.2) return now;
    last = now;
  }
  throw new Error('The view never comes to rest');
}

/** Follows a link in one of the lists: Rooms, Stops or Details. */
export async function choose(page: Page, list: 'Rooms' | 'Stops' | 'Details', name: string): Promise<void> {
  await page.press('button', list);
  await page.until(`document.querySelector('nav[aria-label=${list}]')`);
  await page.press(`nav[aria-label=${list}] a, nav[aria-label=${list}] button`, name);
}

export const names = (page: Page, list: string): Promise<string[]> =>
  page.run((label: string) => [...document.querySelectorAll(`nav[aria-label=${label}] li`)].map((e) => e.textContent!), list);

/** How bright the view is, 0 to 255, and how much is going on in it. A failed picture is flat. */
export async function look(page: Page): Promise<{ light: number; detail: number; warmth: number }> {
  const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 60 });
  const { channels } = await sharp(Buffer.from(data as string, 'base64')).stats();
  const mean = channels.map((c) => c.mean);
  return { light: (mean[0] + mean[1] + mean[2]) / 3, detail: Math.max(...channels.map((c) => c.stdev)), warmth: mean[0] - mean[2] };
}

/** Part of what is on screen, for comparing. Cut out here: Chrome's own cropping counts from the top of the page. For screens at 1×. */
export async function region(page: Page, area: { left: number; top: number; width: number; height: number }): Promise<Buffer> {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  return sharp(Buffer.from(data as string, 'base64')).removeAlpha().extract(area).raw().toBuffer();
}

/** How much two pictures of the same size differ, on average, of 255. */
export const changed = (a: Buffer, b: Buffer): number => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
};

/** Problems worth failing for. three.js announces a change to one of its own parts that React Three Fiber still uses. */
export const problems = (page: Page): string[] => page.problems.filter((p) => !p.includes('THREE.Clock'));

/** Longest a tour stop or the way to the next one takes, with time to spare. */
export const TOUR_SECONDS_LIMIT = 45_000;
