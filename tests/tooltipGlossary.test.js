import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS } from '../src/constants.js';
import { lookupGlossary } from '../src/ui/tooltipGlossary.js';

test('glossary resolves labels with units, uses current limits and ignores inherited object keys', () => {
  assert.match(lookupGlossary('Roof Bulkhead (m)'), /penthouse/);
  assert.ok(lookupGlossary('  Max   Height (m) ').includes(String(LIMITS.MAX_BUILDING_HEIGHT)));
  assert.ok(lookupGlossary('Base width (m)').includes(String(LIMITS.MAX_WIDTH)));
  assert.equal(lookupGlossary('constructor'), '');
  assert.match(lookupGlossary('Height distribution'), /Gaussian/);
});
