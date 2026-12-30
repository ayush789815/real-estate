import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_SECTIONS, chooseSections, menuOf } from '../src/data/sections.ts';
import { useStage, whoseTurn } from '../src/store/stage.ts';

test('the 3D view goes to the section in the middle of the screen', () => {
  assert.equal(whoseTurn('hero', ['hero', 'light'], 'light'), 'light');
  assert.equal(whoseTurn('light', ['light', 'hero'], 'hero'), 'hero');
});

test('while words are in the middle, the view stays as it is for as long as it can be seen', () => {
  assert.equal(whoseTurn('hero', ['hero', 'building'], null), 'hero');
  assert.equal(whoseTurn('hero', ['building'], null), 'building', 'then the next one gets it, before it reaches the middle');
  assert.equal(whoseTurn('hero', [], null), 'hero', 'and covered up it does not change');
});

test('sections come and go in any order', () => {
  const { report } = useStage.getState();
  const now = () => useStage.getState();
  report('hero', { near: true });
  report('hero', { middle: true });
  report('hero', { top: true });
  assert.deepEqual([now().turn, now().top], ['hero', 'hero']);
  // The next one arrives in the middle before the last one is told that it left.
  report('light', { near: true });
  report('light', { middle: true });
  report('hero', { middle: false });
  assert.deepEqual([now().turn, now().middle], ['light', 'light']);
  report('hero', { near: false, top: false });
  assert.deepEqual([now().near, now().top], [['light'], null]);
  report('light', { near: false, middle: false, top: false });
  assert.deepEqual([now().near, now().turn], [[], 'light'], 'nothing to draw');
});

test('visitors only get what is built, on the page and in the menu', () => {
  const visitor = chooseSections('', false);
  assert.ok(visitor.sections.every((s) => s.built && !s.needsRooms));
  assert.deepEqual(chooseSections('?sections=yes', false), visitor);
  const built = new Set(visitor.sections.map((s) => s.id as string));
  for (const { to } of menuOf(visitor.sections, false, '/homes').slice(1)) assert.ok(built.has(to.split('#')[1]), to);
});

test('the outline has the whole page, and its links stay in the outline', () => {
  const { sections, outline } = chooseSections('?sections=all', false);
  assert.deepEqual(sections, ALL_SECTIONS);
  assert.deepEqual(menuOf(sections, outline, '/homes')[1], { name: 'Building', to: '/?sections=all#building' });
  assert.equal(new Set(sections.map((s) => s.id)).size, sections.length);
  for (const s of ALL_SECTIONS) assert.equal(s.built, s.milestone === undefined, `${s.id} is either built or planned`);
});

test('the way into the show home is only on the page once there are rooms to go into', () => {
  const ids = (inside: boolean) => chooseSections('', inside).sections.map((s) => s.id);
  assert.ok(!ids(false).includes('inside'));
  assert.deepEqual(ids(true).filter((id) => id !== 'inside'), ids(false));
  assert.equal(ids(true).indexOf('inside'), ids(true).indexOf('building') + 1);
});
