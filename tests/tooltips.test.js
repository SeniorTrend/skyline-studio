import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { stripTooltipNotes } from '../src/ui/tooltips.js';

describe('tooltip glossary labels', () => {
  test('removes complete notes and keeps unmatched parentheses', () => {
    assert.equal(stripTooltipNotes('Width (m) and height (m)'), 'Width  and height ');
    assert.equal(stripTooltipNotes('A (B\nC) (m)'), 'A (B\nC) ');
    const unmatched = '('.repeat(10000);
    assert.equal(stripTooltipNotes('Width (m)' + unmatched), 'Width ' + unmatched);
  });
});
