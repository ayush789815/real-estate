import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLadder } from '../src/three/core/quality.ts';
import { QualityGovernor } from '../src/three/core/qualityGovernor.ts';

/** Runs the governor for some seconds at a frame rate that may depend on the level. */
function run(governor: QualityGovernor, seconds: number, fpsAt: (level: number) => number): number[] {
  const changes: number[] = [];
  let time = 0;
  while (time < seconds * 1000) {
    const delta = 1000 / fpsAt(governor.level);
    time += delta;
    const level = governor.frame(delta);
    if (level !== null) changes.push(level);
  }
  return changes;
}

test('holds still at a steady 60', () => {
  assert.deepEqual(run(new QualityGovernor(5), 120, () => 60), []);
});

test('ignores a one-second dip', () => {
  const governor = new QualityGovernor(5);
  run(governor, 5, () => 60);
  assert.deepEqual(run(governor, 1, () => 45), []);
  assert.deepEqual(run(governor, 5, () => 60), []);
});

test('holds still between the two thresholds', () => {
  assert.deepEqual(run(new QualityGovernor(5), 120, () => 56), []);
});

test('drops within four seconds of a sustained 46 fps', () => {
  const governor = new QualityGovernor(5);
  const changes = run(governor, 4, (level) => (level === 0 ? 46 : 60));
  assert.deepEqual(changes, [1]);
});

test('never oscillates: a level that fails after a climb is ruled out', () => {
  const changes = run(new QualityGovernor(5), 600, (level) => (level === 0 ? 46 : 60));
  assert.deepEqual(changes, [1, 0, 1]);
});

test('climbs back when a temporary load has gone', () => {
  const governor = new QualityGovernor(5);
  run(governor, 4, (level) => (level === 0 ? 46 : 60));
  assert.equal(governor.level, 1);
  assert.deepEqual(run(governor, 120, () => 60), [0]);
});

test('restores quality when the display itself is capped at 30 fps', () => {
  const governor = new QualityGovernor(5);
  run(governor, 60, () => 30);
  assert.equal(governor.level, 0);
  assert.deepEqual(run(governor, 60, () => 30), []);
});

test('keeps dropping while it helps, and stops at the last level', () => {
  const governor = new QualityGovernor(4);
  run(governor, 60, (level) => 20 + level * 9);
  assert.equal(governor.level, 3);
});

test('a hidden tab does not count as slow', () => {
  const governor = new QualityGovernor(5);
  run(governor, 5, () => 60);
  for (let i = 0; i < 20; i++) assert.equal(governor.frame(1000), null);
  assert.equal(governor.level, 0);
});

test('recovers fully after another program hogs the GPU for a while', () => {
  const governor = new QualityGovernor(5);
  run(governor, 5, () => 60);
  const during = run(governor, 60, () => 33);
  assert.equal(governor.level, 0, 'lowering quality did not help, so it should be back');
  assert.ok(during.length <= 3, `changed ${during.length} times`);
  run(governor, 60, () => 60);
  assert.equal(governor.level, 0);
  // And it still protects the frame rate afterwards.
  assert.deepEqual(run(governor, 4, (level) => (level === 0 ? 46 : 60)), [1]);
});

test('climbs all the way back when only the first drop came before the hogging', () => {
  const governor = new QualityGovernor(5);
  run(governor, 4, () => 50);
  run(governor, 30, () => 33);
  run(governor, 180, () => 60);
  assert.equal(governor.level, 0);
});

test('every step down the ladder is cheaper: never more pixels than the one before', () => {
  for (const ratio of [1, 1.25, 1.5, 2, 3]) {
    for (const tier of ['high', 'medium', 'low'] as const) {
      const ladder = buildLadder(tier, ratio);
      assert.equal(ladder[0].tier, tier);
      for (let i = 1; i < ladder.length; i++) {
        assert.ok(ladder[i].dpr <= ladder[i - 1].dpr, `${tier} at ${ratio}: ${JSON.stringify(ladder)}`);
        assert.ok(ladder[i].dpr < ladder[i - 1].dpr || ladder[i].tier !== ladder[i - 1].tier);
      }
    }
  }
});

test('carries on from the level another page settled on', () => {
  const governor = new QualityGovernor(5, {}, 3);
  assert.deepEqual(run(governor, 10, (level) => (level < 4 ? 40 : 60)), [4]);
  const recovered = new QualityGovernor(5, {}, 3);
  assert.deepEqual(run(recovered, 60, () => 60), [2, 1, 0]);
});
