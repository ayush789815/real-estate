import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY } from '../src/data/day.ts';
import { FEATURED, HOLDS, LIGHT_SHOTS, lightHour } from '../src/data/featured.ts';
import { LANDSCAPE, PORTRAIT } from '../src/data/heroShots.ts';
import { HOMES, findHome } from '../src/data/homes.ts';
import { SEASONS, sunOn, withLightLike } from '../src/data/sunHours.ts';
import { halfDay } from '../src/data/sunPath.ts';
import { sunDirection } from '../src/three/daylight/sun.ts';

const FACING = { south: [0, 1], east: [1, 0], west: [-1, 0] } as const;

test('sun hours agree with the sun that lights the 3D view', () => {
  for (const { id, declination } of SEASONS) {
    for (const [side, [x, z]] of Object.entries(FACING) as [keyof typeof FACING, readonly [number, number]][]) {
      const [from, to] = sunOn(side, declination);
      for (let hour = 0.05; hour < 24; hour += 0.1) {
        if (Math.min(Math.abs(hour - from), Math.abs(hour - to)) < 0.02) continue;
        const sun = sunDirection(hour, undefined, declination);
        const shines = sun.y > 0 && sun.x * x + sun.z * z > 0;
        assert.equal(hour > from && hour < to, shines, `${id}, ${side}, ${hour.toFixed(2)} o'clock`);
      }
    }
  }
});

test('days are as long as they are at 44° north', () => {
  const [winter, , summer] = SEASONS.map((s) => 2 * halfDay(s.declination));
  assert.ok(Math.abs(winter - 8.7) < 0.1 && Math.abs(summer - 15.3) < 0.1, `${winter} and ${summer} hours`);
});

test('the homes on the homepage are available and have the light they are shown for', () => {
  const october = SEASONS.find((s) => s.id === 'october')!;
  const sides = ['east', 'south', 'west'] as const;
  for (const [i, { home, hour, title }] of FEATURED.entries()) {
    assert.equal(home.status, 'available', home.id);
    assert.ok(title.startsWith(home.id));
    const side = sides[i];
    assert.ok(home.faces.includes(side));
    const [from, to] = sunOn(side, october.declination);
    assert.ok(hour > from && hour < to, `${home.id} has the sun at ${hour}`);
  }
});

test('the view passes from the hero to the homes without a jump', () => {
  for (const [shots, hero] of [[LIGHT_SHOTS.landscape, LANDSCAPE], [LIGHT_SHOTS.portrait, PORTRAIT]] as const) {
    assert.deepEqual({ ...shots[0], at: 1 }, { ...hero.at(-1)!, at: 1 });
    assert.ok(shots.every((s, i) => i === 0 || s.at > shots[i - 1].at), 'one after the other');
    assert.equal(shots.at(-1)!.at, 1);
    for (const { position } of shots) assert.ok(position[2] > 12 && position[1] > 1, 'in front of the building, above the water');
  }
  assert.equal(lightHour(0), DAY.end);
  let before = lightHour(0);
  for (let p = 0; p <= 1; p += 0.001) {
    const now = lightHour(p);
    assert.ok(now >= DAY.start && now <= DAY.end && Math.abs(now - before) < 0.1, `at ${p.toFixed(3)}`);
    before = now;
  }
  for (const [i, [from, to]] of HOLDS.entries()) for (const p of [from, (from + to) / 2, to]) assert.equal(lightHour(p), FEATURED[i].hour);
});

test('homes with the same light face the same ways, are available, and come nearest first', () => {
  const others = withLightLike(findHome('0603')!, HOMES);
  assert.deepEqual(others.map((h) => h.id).slice(0, 3), ['0503', '0803', '0303']);
  for (const home of HOMES) {
    for (const other of withLightLike(home, HOMES)) assert.ok(other.id !== home.id && other.status === 'available' && other.faces.join() === home.faces.join());
  }
});
