import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judgeDevice, type Signals } from '../src/three/core/device.ts';

const laptop: Signals = { touch: false, shortSide: 900, cores: 8, memory: 8, graphics: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)' };
const phone: Signals = { touch: true, shortSide: 390, cores: 8, memory: 8, graphics: 'Adreno (TM) 740' };
const tier = (signals: Signals) => judgeDevice(signals).tier;

test('a good computer starts at the top, and one that says little is trusted', () => {
  assert.equal(tier(laptop), 'high');
  assert.equal(tier({ ...laptop, memory: undefined, graphics: undefined }), 'high');
  assert.equal(tier({ ...laptop, graphics: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)' }), 'high');
});

test('older laptops start in the middle', () => {
  assert.equal(tier({ ...laptop, cores: 4 }), 'medium');
  for (const graphics of ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', 'Intel(R) HD Graphics 530', 'Intel Iris Plus Graphics 640']) {
    assert.equal(tier({ ...laptop, graphics }), 'medium', graphics);
  }
});

test('phones start in the middle, weak ones at the bottom', () => {
  assert.equal(tier(phone), 'medium');
  for (const graphics of ['Adreno (TM) 506', 'Adreno (TM) 610', 'Mali-G52 MC2', 'Mali-T830', 'PowerVR Rogue GE8320']) {
    assert.equal(tier({ ...phone, graphics }), 'low', graphics);
  }
  for (const graphics of ['Adreno (TM) 660', 'Adreno (TM) 740', 'Mali-G710', 'Mali-G78 MP14', 'Apple GPU']) {
    assert.equal(tier({ ...phone, graphics }), 'medium', graphics);
  }
  assert.equal(tier({ ...phone, memory: 2 }), 'low');
});

test('a computer without a graphics chip starts at the bottom', () => {
  assert.equal(tier({ ...laptop, graphics: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)))' }), 'low');
  assert.equal(tier({ ...laptop, graphics: 'llvmpipe (LLVM 15.0.7, 256 bits)' }), 'low');
});

test('memory follows the size of the device, not how fast it draws', () => {
  const reach = (signals: Signals) => judgeDevice(signals).budget.reach;
  assert.equal(reach(laptop), Infinity);
  assert.equal(reach({ ...laptop, graphics: 'Intel(R) UHD Graphics 620' }), Infinity);
  assert.equal(reach({ ...phone, shortSide: 820 }), 2);
  assert.equal(reach(phone), 1);
});
