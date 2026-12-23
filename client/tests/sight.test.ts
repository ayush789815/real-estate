import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import type { Rect } from '../src/data/apartments/plan.ts';
import { halfWidth, sightFrom } from '../src/data/apartments/sight.ts';
import { solids } from '../src/data/apartments/solids.ts';

const walls = solids(plan).filter((s) => s.kind === 'wall').map((s) => s.area);
const within = ([x0, z0, x1, z1]: Rect, x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1;
const roomAt = (x: number, z: number) => plan.rooms.find((r) => r.area.some((a) => within(a, x, z)));

/** Everything a straight line of sight passes before it meets a wall, found the slow way. */
function pass(x: number, z: number, angle: number): { rooms: Set<string>; outside: boolean } {
  const rooms = new Set<string>();
  const [dx, dz] = [-Math.sin(angle) * 0.02, -Math.cos(angle) * 0.02];
  for (let i = 0; i < 2000; i++, x += dx, z += dz) {
    if (walls.some((w) => within(w, x, z))) return { rooms, outside: false };
    const room = roomAt(x, z);
    if (room) rooms.add(room.id);
    if (x < 5 || x > 18.5 || z < -8.2 || z > 11) return { rooms, outside: true };
  }
  return { rooms, outside: false };
}

// The same numbers every time.
let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

test('never leaves out a room or a view that a line of sight reaches', () => {
  let lines = 0;
  for (const { id, area } of plan.rooms) {
    for (let i = 0; i < 60; i++) {
      const [x0, z0, x1, z1] = area[i % area.length];
      const [x, z] = [x0 + random() * (x1 - x0), z0 + random() * (z1 - z0)];
      const [yaw, half] = [random() * Math.PI * 6 - Math.PI * 3, 0.3 + random() * 0.9];
      const sight = sightFrom(plan, x, z, yaw, half)!;
      for (let k = 0; k <= 24; k++) {
        const real = pass(x, z, yaw - half + (2 * half * k) / 24);
        const where = `from ${id} at ${x.toFixed(2)}, ${z.toFixed(2)} looking ${yaw.toFixed(2)}`;
        for (const room of real.rooms) assert.ok(sight.rooms.has(room), `${room} is missing ${where}`);
        if (real.outside) assert.ok(sight.outside, `the outside is missing ${where}`);
        lines++;
      }
    }
  }
  assert.ok(lines > 20000);
});

test('does leave out what cannot be seen', () => {
  const look = (room: string, yaw: number) => {
    const { from } = plan.views.find((v) => v.room === room)!;
    return sightFrom(plan, from[0], from[1], yaw, 0.55)!;
  };
  // The utility room has no window, and its back wall no door.
  assert.deepEqual(look('Utility', Math.PI), { rooms: new Set(['Utility']), outside: false });
  assert.equal(look('CommonBath', Math.PI).outside, false);
  assert.deepEqual([...look('Bedroom2', -Math.PI / 2).rooms], ['Bedroom2']);
  // Turned to the harbour, nobody sees the bedrooms behind.
  const living = look('Living', Math.PI);
  assert.ok(living.outside && living.rooms.has('Balcony'));
  assert.ok(!living.rooms.has('Bedroom2') && !living.rooms.has('MasterBath') && !living.rooms.has('Hall'));
});

test('outside the plan nothing is left out', () => {
  assert.equal(sightFrom(plan, 40, 40, 0, 0.5), null);
});

test('a view up or down takes in more of the room', () => {
  const level = halfWidth(1, 1.6, 0);
  assert.ok(Math.abs(level - Math.atan(Math.tan(0.5) * 1.6)) < 1e-9);
  assert.ok(halfWidth(1, 1.6, 0.6) > level);
  assert.equal(halfWidth(1, 1.6, 0.6), halfWidth(1, 1.6, -0.6));
  assert.ok(halfWidth(1.2, 1.6, 1.25) > Math.PI / 2);
});
