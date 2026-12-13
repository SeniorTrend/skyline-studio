import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { stripTooltipNotes } from '../src/ui/tooltips.js';
import { createTooltipTiming } from '../src/ui/tooltipTiming.js';

test('rapid exits cancel a pending tooltip and re-entry cancels delayed dismissal', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const changes = [];
  const timing = createTooltipTiming(() => changes.push('hide'));
  const show = () => changes.push('show');
  timing.enter(show);
  t.mock.timers.tick(150);
  timing.leave();
  t.mock.timers.tick(200);
  assert.deepEqual(changes, ['hide']);
  timing.enter(show, true);
  timing.leave();
  timing.enter(show);
  t.mock.timers.tick(100);
  assert.deepEqual(changes, ['hide', 'show']);
  timing.destroy();
  t.mock.timers.tick(300);
  assert.deepEqual(changes, ['hide', 'show', 'hide']);
});

describe('tooltip glossary labels', () => {
  test('removes complete notes and keeps unmatched parentheses', () => {
    assert.equal(stripTooltipNotes('Width (m) and height (m)'), 'Width  and height ');
    assert.equal(stripTooltipNotes('A (B\nC) (m)'), 'A (B\nC) ');
    const unmatched = '('.repeat(10000);
    assert.equal(stripTooltipNotes('Width (m)' + unmatched), 'Width ' + unmatched);
  });
});
