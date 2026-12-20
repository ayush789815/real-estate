import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CORNER_BAY as plan } from '../src/data/apartments/cornerBay.ts';
import { parseStay, roomSlug, tourPath } from '../src/data/apartments/inside.ts';
import { around, secondsAt, stopNear, tourOf, type Stop } from '../src/data/apartments/tour.ts';
import { findHome } from '../src/data/homes.ts';
import { makeLeg, pace, poseAt, SPEED, TURNING, turnBetween, type Pose } from '../src/three/interior/tour/leg.ts';
import { BODY, isClear, makeGround, rectEdges } from '../src/three/interior/walk/collision.ts';
import { route } from '../src/three/interior/walk/route.ts';
import { gap, grounds, raw } from './grounds.ts';

const stops = tourOf(plan);
const poseOf = ({ from, to, down = 3 }: Stop): Pose => ({ x: from[0], z: from[1], yaw: Math.atan2(from[0] - to[0], from[1] - to[1]), pitch: -(down * Math.PI) / 180 });
const inside = (room: string, [x, z]: readonly [number, number]) =>
  plan.rooms.find((r) => r.id === room)!.area.some((a) => x >= a[0] && x <= a[2] && z >= a[1] && z <= a[3]);

test('every stop stands in its own room, says something, and has an address', () => {
  assert.equal(new Set(stops.map((s) => s.room)).size, stops.length);
  for (const stop of stops) {
    assert.ok(inside(stop.room, stop.from), stop.room);
    assert.equal(stop.text.split('. ').length, 2, `${stop.room}: two sentences`);
    assert.ok(secondsAt(stop) > 7 && secondsAt(stop) < 16, stop.room);
    for (const [name, ground] of Object.entries(grounds)) assert.ok(isClear(ground, ...stop.from), `${stop.room} in ${name}`);
    const home = findHome('0603')!;
    assert.deepEqual(parseStay(home, stop.room === 'Foyer' ? undefined : roomSlug(stop.room), true), { home, plan, room: stop.room, tour: true });
  }
  assert.equal(tourPath('0603', 'MasterBath'), '/homes/0603/tour/master-bath');
  assert.equal(parseStay(findHome('0603')!, 'utility', true), null, 'no stop there');
  assert.equal(parseStay(findHome('0601')!, undefined, true), null, 'no plan of that home');
});

test('the tour is joined at the nearest stop', () => {
  for (const stop of stops) assert.equal(stopNear(plan, stop.room), stop);
  const joined = Object.fromEntries(['Hall', 'Dressing', 'MasterBalcony', 'Utility', 'CommonBath'].map((r) => [r, stopNear(plan, r).room]));
  assert.deepEqual(joined, { Hall: 'Foyer', Dressing: 'Master', MasterBalcony: 'Master', Utility: 'Foyer', CommonBath: 'Foyer' });
  assert.equal(around(plan, 'Foyer').before, undefined);
  assert.equal(around(plan, 'Balcony').after, undefined);
  assert.equal(around(plan, 'Kitchen').after?.room, 'Master');
});

/** Plays a leg at 60 frames a second and checks every frame, the way the website does. */
function ride(name: string, from: Pose, to: Pose, what: string): number {
  const leg = makeLeg(grounds[name], from, to);
  assert.ok(leg, `${what}: there is a way`);
  const dt = 1 / 60;
  let [at, speed, seconds] = [0, 0, 0];
  let last = poseAt(leg, 0);
  assert.ok(Math.hypot(last.x - from.x, last.z - from.z) < 1e-6 && Math.abs(turnBetween(last.yaw, from.yaw)) < 1e-6, `${what}: starts where the camera is`);
  let turning = 0;
  while (at < leg.seconds - 1e-3) {
    speed = pace(speed, leg.seconds - at, true, dt);
    at = Math.min(leg.seconds, at + speed * dt);
    seconds += dt;
    assert.ok(seconds < 60, `${what}: arrives`);
    const pose = poseAt(leg, at);
    assert.ok(isClear(grounds[name], pose.x, pose.z), `${what}: touches something at ${pose.x.toFixed(2)}, ${pose.z.toFixed(2)}`);
    assert.ok(gap(raw[name], pose.x, pose.z) > BODY - 0.002, `${what}: too close at ${pose.x.toFixed(2)}, ${pose.z.toFixed(2)}`);
    assert.ok(Math.hypot(pose.x - last.x, pose.z - last.z) / dt <= SPEED * 1.001, `${what}: too fast`);
    const turn = (pose.yaw - last.yaw) / dt;
    assert.ok(Math.abs(turn) <= TURNING * 1.001, `${what}: turns too fast, ${((turn * 180) / Math.PI).toFixed(0)}° a second`);
    assert.ok(Math.abs(turn - turning) / dt < 4, `${what}: jerks, ${(Math.abs(turn - turning) / dt).toFixed(1)} at ${pose.x.toFixed(2)}, ${pose.z.toFixed(2)}`);
    turning = turn;
    last = pose;
  }
  assert.ok(Math.hypot(last.x - to.x, last.z - to.z) < 0.01 && Math.abs(turnBetween(last.yaw, to.yaw)) < 0.01, `${what}: ends at the stop`);
  return seconds;
}

for (const name of Object.keys(grounds)) {
  test(`${name}: every path of the tour clears walls and furniture, within the comfort limits`, (t) => {
    let total = 0;
    for (const [i, stop] of stops.entries()) {
      total += secondsAt(stop);
      if (i && !stop.dissolve) {
        const seconds = ride(name, poseOf(stops[i - 1]), poseOf(stop), `${stops[i - 1].room} to ${stop.room}`);
        t.diagnostic(`${stops[i - 1].room} to ${stop.room}: ${seconds.toFixed(1)} s`);
        total += seconds;
      }
    }
    t.diagnostic(`whole tour: ${(total / 60).toFixed(1)} minutes`);
    assert.ok(total > 90 && total < 300, `${total} s`);
  });

  test(`${name}: the tour can be joined from anywhere, facing any way`, () => {
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (const room of plan.rooms) {
      for (let i = 0, tries = 0; i < 3 && tries < 400; tries++) {
        const area = room.area[Math.floor(random() * room.area.length)];
        const [x, z] = [area[0] + random() * (area[2] - area[0]), area[1] + random() * (area[3] - area[1])];
        if (!isClear(grounds[name], x, z) || !route(grounds[name], [x, z], stops[0].from)) continue;
        i++;
        ride(name, { x, z, yaw: random() * 12 - 6, pitch: random() - 0.5 }, poseOf(stopNear(plan, room.id)), `${room.id} ${x.toFixed(2)}, ${z.toFixed(2)}`);
      }
    }
  });
}

test('a turn on the spot is a leg too, and there is none through a wall', () => {
  const ground = makeGround(rectEdges([4, -5, 4.1, 5]), [[-5, -5, 5, 5]]);
  const turn = makeLeg(ground, { x: 0, z: 0, yaw: 0, pitch: 0 }, { x: 0, z: 0, yaw: Math.PI / 2, pitch: 0 })!;
  assert.ok(turn.seconds > 90 / 35 - 0.01 && turn.seconds < 3.5, `${turn.seconds} s for a quarter turn`);
  assert.equal(makeLeg(ground, { x: 0, z: 0, yaw: 0, pitch: 0 }, { x: 4.7, z: 0, yaw: 0, pitch: 0 }), null);
});

test('pausing slows to a stop, and going on speeds up again', () => {
  let speed = 1;
  let seconds = 0;
  for (; speed > 0; seconds += 1 / 60) speed = pace(speed, 10, false, 1 / 60);
  assert.ok(seconds > 0.4 && seconds < 1.5, `${seconds} s`);
  assert.ok(pace(0, 10, true, 1 / 60) > 0);
});
