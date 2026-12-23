import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { TEST, choose, focused, heading, look, names, path, problems, rest, shown, visit, where } from './app.ts';
import { DEVICES } from './chrome.ts';

const at = visit({ ...DEVICES.desktop, width: 1280, height: 800, dpr: 1 });
const inRoom = (id: string, x: number, z: number) =>
  plan.rooms.find((r) => r.id === id)!.area.some(([x0, z0, x1, z1]) => x > x0 - 0.35 && x < x1 + 0.35 && z > z0 - 0.35 && z < z1 + 0.35);

test('the way in, and the way out again', async () => {
  const { page } = at;
  await at.go(`/homes/0603${TEST}`);
  await page.press('#enter-home');
  await page.until('document.querySelector("#room-name")');
  await shown(page);
  assert.equal(await heading(page), 'Entrance foyer');
  assert.equal(await focused(page), 'room-name');
  await page.press('a', 'Back to the building');
  await page.until('document.querySelector("#enter-home")');
  await shown(page);
  assert.equal(await heading(page), 'Home 0603');
});

test('every room is one choice away, has its own address and something to see', async () => {
  const { page } = at;
  await at.go(`/homes/0603/inside${TEST}`);
  await page.press('button', 'Rooms');
  assert.deepEqual(await names(page, 'Rooms'), plan.rooms.map((r) => r.name));
  await page.key('Escape');
  assert.equal(await focused(page), 'Rooms');
  for (const { id, name } of plan.rooms) {
    await choose(page, 'Rooms', name);
    await page.until(`document.querySelector('h1').textContent === ${JSON.stringify(name)}`);
    await shown(page);
    const { x, z } = await rest(page);
    assert.ok(inRoom(id, x, z), `${name}: standing at ${x}, ${z}`);
    const { light, detail } = await look(page);
    assert.ok(light > 40 && detail > 8, `${name} is empty: light ${light.toFixed()}, detail ${detail.toFixed()}`);
  }
});

test('walks with the keys, and stops at furniture and walls', async () => {
  const { page } = at;
  await at.go(`/homes/0603/inside${TEST}`);
  const start = await rest(page);
  await page.key('w', 700);
  const near = await rest(page);
  assert.ok(Math.hypot(near.x - start.x, near.z - start.z) > 0.7, 'walks down the open foyer');
  // The sofa stands right in front of the living room's viewpoint: people slide along it, a quarter of a metre away.
  await at.go(`/homes/0603/inside/living${TEST}`);
  await rest(page);
  await page.key('w', 700);
  const beside = await rest(page);
  const sofa = plan.items.find((i) => i.id === 'Living_Sofa')!.area;
  assert.ok(beside.z <= sofa[1] - 0.24 && beside.x > 8.6, `stopped by the sofa, at ${beside.x}, ${beside.z}`);
  for (const key of ['a', 'w', 'd', 's', 'ArrowUp', 'ArrowRight']) {
    await page.key(key, 1300);
    const { x, z } = await where(page);
    assert.ok(plan.rooms.some((r) => inRoom(r.id, x, z)), `left the home at ${x}, ${z}`);
  }
  const before = await rest(page);
  await page.key('e', 400);
  assert.notEqual((await rest(page)).turn, before.turn);
});

test('walks from room to room, and the name and address follow', async () => {
  const { page } = at;
  await at.go(`/homes/0603/inside/hall${TEST}`);
  // Looks east down the hall; the foyer is behind.
  await page.key('s', 1500);
  await page.until('document.querySelector("h1").textContent === "Entrance foyer"');
  assert.equal(await path(page), '/homes/0603/inside');
});

test('walks to where the floor is clicked, and looks around by dragging', async () => {
  const { page } = at;
  await at.go(`/homes/0603/inside/master${TEST}`);
  const start = await rest(page);
  await page.drag([700, 300], [400, 380]);
  const turned = await rest(page);
  assert.ok(Math.abs(turned.turn - start.turn) > 5);
  await page.press('button', 'Look left');
  assert.ok(Math.abs((await rest(page)).turn - turned.turn) > 20);
  await choose(page, 'Rooms', 'Entrance foyer');
  await shown(page);
  const foyer = await rest(page);
  await page.pressAt(640, 560);
  const there = await rest(page);
  assert.ok(Math.hypot(there.x - foyer.x, there.z - foyer.z) > 0.5, 'walked to the click');
});

test('nothing went wrong behind the scenes', () => assert.deepEqual(problems(at.page), []));
