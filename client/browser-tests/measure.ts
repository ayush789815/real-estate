/**
 * Measures drawing speed and graphics memory on a few views: npm run measure.
 * Names after it pick devices and views: npm run measure -- phone Hero Kitchen
 * The graphics card is this computer's own. What a phone's screen and memory
 * settings do to the load is real; how fast a phone would draw it is not measured.
 */
import { open, scrollLight, scrollSection, TEST } from './app.ts';
import { Browser, DEVICES, wait, type Device, type Page } from './chrome.ts';
import { installMeter, type Capacity, type Memory, type Reading } from './meter.ts';
import { serve } from './serve.ts';

const site = await serve();
const wanted = process.argv.slice(2);
const only = <T>(list: T[], name: (item: T) => string): T[] => {
  const found = list.filter((item) => wanted.some((w) => name(item).startsWith(w)));
  return found.length ? found : list;
};
const devices = only([DEVICES.desktop, DEVICES.tabletWide, DEVICES.phone] as Device[], (d) => d.name);
const all: [string, string, ((page: Page) => Promise<unknown>)?][] = [
  ['Hero, sunrise', '/'],
  ['A home by its light', '/', (page) => scrollLight(page, 0.6)],
  ['The building apart', '/', (page) => scrollSection(page, 'building', 0.2)],
  ['Its corner', '/', (page) => scrollSection(page, 'building', 0.68)],
  ['From the bay of a home', '/homes/0603/details'],
  ['Explorer', '/homes'],
  ['Living room', `/homes/0603/inside/living${TEST}`],
  ['Living room, evening', `/homes/0603/inside/living${TEST}`, (page) => page.press('button', 'Evening')],
  ['Kitchen', `/homes/0603/inside/kitchen${TEST}`],
  ['Master bathroom', `/homes/0603/inside/master-bath${TEST}`],
  ['Hall', `/homes/0603/inside/hall${TEST}`],
];
const views = only(all, ([name]) => name);

async function measure(device: Device): Promise<void> {
  const browser = await Browser.start();
  try {
    const page = await browser.page(device);
    await page.onLoad(`(${installMeter})()`);
    const rows: Record<string, Record<string, string | number>> = {};
    for (const [name, path, prepare] of views) {
      page.bytes = 0;
      const begun = Date.now();
      // Held at the quality this kind of device starts with, so that every view is measured alike.
      await open(page, `${site.url}${path}${path.includes('?') ? '&' : '?'}quality=${device.touch ? 'medium' : 'high'}`);
      const seconds = (Date.now() - begun) / 1000;
      await prepare?.(page);
      // Reflections of all the rooms have been taken by then.
      await wait(4000);
      const reading = await page.run<Reading>('meter.read(2000)');
      const capacity = await page.run<Capacity>('meter.capacity(60)');
      const memory = await page.run<Memory>('meter.memory()');
      rows[name] = {
        'frames/s': reading.fps, '95% under ms': reading.slowMs, 'flat out ms': capacity.msPerFrame, 'draw calls': reading.calls, 'triangles k': Math.round(reading.triangles / 1000),
        'pictures MB': memory.texturesMB, 'drawn MB': memory.targetsMB, 'shapes MB': memory.buffersMB, 'loaded in s': seconds.toFixed(1), 'loaded MB': (page.bytes / 1e6).toFixed(1),
      };
    }
    console.log(`\n${device.name}: ${device.width} × ${device.height}, ${device.dpr}×, ${device.touch ? 'medium' : 'high'} quality`);
    console.table(rows);
  } finally {
    await browser.stop();
  }
}

try {
  // One at a time: they would share the graphics card.
  for (const device of devices) await measure(device);
} finally {
  site.stop();
}
