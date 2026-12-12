import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { LIMITS } from '../src/constants.js';
import {
  DAYTIME_TONES,
  HIGH_CONTRAST_ACCENTS,
  clampArchitecturalColor,
  computeContrastRatio,
  getTone,
  resolveHighContrastTone,
} from '../src/palettes.js';
import { normalizeBuilding } from '../src/buildingSchema.js';
import { createDefaultSkyline } from '../src/presets.js';

describe('presets & palettes', () => {
  test('default skyline has Lobby + Zone A defaults, zero mechanical floors, compulsory bulkheads, and unique names', () => {
    const skyline = createDefaultSkyline();
    assert.ok(skyline.length >= 12);

    const names = new Set(skyline.map((b) => b.name));
    assert.equal(names.size, skyline.length, 'all default building names must be unique');

    const heights = skyline.map((b) => b.height);
    assert.ok(Math.min(...heights) >= 50 && Math.min(...heights) <= 75);
    assert.ok(Math.max(...heights) >= 400 && Math.max(...heights) <= 450);

    const steinway = skyline.find((b) => b.name === '111 West 57th');
    assert.ok(steinway, 'default skyline should include 111 West 57th');
    assert.ok(steinway.width <= 20 && steinway.height >= 420);

    for (const b of skyline) {
      assert.equal(b.zones.length, 2, `${b.name} should default to 2 zones (Lobby + Zone A)`);
      assert.equal(b.zones[0].kind, 'lobby');
      assert.equal(b.zones[1].kind, 'occupied');
      assert.equal(b.hasMechanical, false, `${b.name} must not have mechanical floors by default`);
      assert.ok(
        b.zones[0].floorHeight > b.zones[1].floorHeight,
        `${b.name} lobby must be taller than typical floor height`
      );
      assert.ok(
        b.zones[1].floorHeight >= LIMITS.DEFAULT_MIN_FLOOR_HEIGHT &&
          b.zones[1].floorHeight <= LIMITS.DEFAULT_MAX_FLOOR_HEIGHT
      );

      assert.ok(b.bulkhead, `${b.name} must have a compulsory roof bulkhead`);
      assert.ok(b.bulkhead.height >= LIMITS.MIN_BULKHEAD_HEIGHT);
      assert.ok(b.bulkhead.width >= LIMITS.MIN_BULKHEAD_WIDTH && b.bulkhead.width <= b.width - 2);
      assert.equal(b.totalHeight, Number((b.height + b.bulkhead.height).toFixed(2)));
    }
  });

  test('facade palette includes expanded blue tones and mechBarFill on every tone', () => {
    assert.ok(DAYTIME_TONES.length >= 14);
    const blueKeys = DAYTIME_TONES.filter((t) =>
      /blue|cerulean|cobalt|curtain|teal/i.test(`${t.key} ${t.label}`)
    );
    assert.ok(blueKeys.length >= 7, 'should offer at least 7 blue/glass tones');
    for (const tone of DAYTIME_TONES) {
      assert.ok(tone.mechBarFill, `${tone.key} missing mechBarFill`);
    }
  });

  test('WCAG AAA high-contrast accents and multi-family building tone substitution pass contrast math', () => {
    assert.ok(
      computeContrastRatio(HIGH_CONTRAST_ACCENTS.light, '#ffffff') >= 7.0,
      'Light HC accent must meet WCAG AAA 7:1 on white'
    );
    assert.ok(
      computeContrastRatio(HIGH_CONTRAST_ACCENTS.dark, '#000000') >= 7.0,
      'Dark HC accent must meet WCAG AAA 7:1 on black'
    );

    for (const isDusk of [false, true]) {
      const uniqueFills = new Set();
      for (const tone of DAYTIME_TONES) {
        const hc = resolveHighContrastTone(tone.key, { isDusk });
        uniqueFills.add(hc.fill);
        const strokeRatio = computeContrastRatio(hc.fill, hc.stroke);
        const floorRatio = computeContrastRatio(hc.fill, hc.floorLine);
        assert.ok(
          strokeRatio >= 7.0,
          `${tone.key} (isDusk=${isDusk}) fill/stroke contrast ${strokeRatio.toFixed(2)} < 7.0`
        );
        assert.ok(
          floorRatio >= 4.5,
          `${tone.key} (isDusk=${isDusk}) fill/floorLine contrast ${floorRatio.toFixed(2)} < 4.5`
        );
      }
      assert.ok(
        uniqueFills.size >= 4,
        `expected >= 4 distinguishable HC material families (isDusk=${isDusk}), got ${uniqueFills.size}`
      );
    }
  });

  test('includes green, dark blue, and black architectural tones plus auto-clamping custom hex picker', () => {
    const keys = new Set(DAYTIME_TONES.map((t) => t.key));
    for (const key of [
      'jade-glass',
      'sage-glass',
      'emerald-glass',
      'aqua-curtain',
      'glacier-cyan',
      'deep-lagoon',
      'baltic-petrol',
      'midnight-blue',
      'prussian-blue',
      'graphite-charcoal',
      'obsidian-black',
    ]) {
      assert.ok(keys.has(key), `expected tone "${key}" in DAYTIME_TONES`);
    }

    const neon = clampArchitecturalColor('#ff00ff');
    assert.equal(neon.clamped, true);
    assert.notEqual(neon.hex, '#ff00ff');

    const pureBlack = clampArchitecturalColor('#000000');
    assert.equal(pureBlack.clamped, true);
    assert.notEqual(pureBlack.hex, '#000000');

    const pureWhite = clampArchitecturalColor('#ffffff');
    assert.equal(pureWhite.clamped, true);
    assert.notEqual(pureWhite.hex, '#ffffff');

    const b = normalizeBuilding({ key: 'c1', name: 'Custom Tower', x: 100, width: 40, tone: '#00ff88' });
    assert.equal(b.tone, clampArchitecturalColor('#00ff88').hex);
    const derived = getTone(b.tone);
    assert.equal(derived.fill, b.tone);
    assert.ok(derived.stroke && derived.floorLine && derived.lobbyFill && derived.mechBarFill);
  });
});
