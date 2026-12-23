import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { detailsIn } from '../src/data/apartments/details.ts';
import { TEST, choose, focused, itemName, names, rest, shown, visit } from './app.ts';
import { wait, type Device } from './chrome.ts';

/** Every item, from the list and by its marker in the view, with whatever this device points with. */
export function testItems(device: Device): void {
  const at = visit(device);
  for (const { id, name: room } of plan.rooms) {
    const items = detailsIn(plan, id);
    if (!items.length) continue;
    test(`${device.name}: everything in the ${room.toLowerCase()} opens`, async () => {
      const { page } = at;
      await at.go(`/homes/0603/inside/foyer${TEST}`.replace('foyer', id.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()));
      await page.press('button', 'Details');
      assert.deepEqual(await names(page, 'Details'), items.map((i) => i.name));
      await page.key('Escape');
      for (const { name } of items) {
        await choose(page, 'Details', name);
        await page.until(`document.querySelector('#item-name')?.textContent === ${JSON.stringify(name)}`);
        assert.equal(await focused(page), 'item-name');
        await rest(page);
        const dot = await page.run(() => {
          const open = [...document.querySelectorAll('[data-shown]')].find((e) => e.querySelector('.bg-lamp'))?.getBoundingClientRect();
          return open ? { x: open.x + open.width / 2, y: open.y + open.height / 2 } : null;
        });
        assert.ok(dot, `${name}: its marker is in view`);
        assert.ok(await page.run((x: number, y: number) => document.elementFromPoint(x, y) instanceof HTMLCanvasElement, dot.x, dot.y), `${name}: nothing covers its marker`);
        await page.key('Escape');
        await page.until('!document.querySelector("#item-name")');
        assert.equal(await focused(page), 'Details', `${name}: focus goes back`);
        await wait(120);
        await page.pressAt(dot.x, dot.y);
        await page.until('document.querySelector("#item-name")', 3000).catch(() => assert.fail(`${name}: its marker does nothing`));
        assert.equal(await itemName(page), name, 'the marker opens the same thing');
        await page.press('button', 'Close');
        await page.until('!document.querySelector("#item-name")');
      }
      await shown(page);
    });
  }
}
