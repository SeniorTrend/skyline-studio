// Unit tests for v0.8.1 Visual Export (1:1 SVG) & Drafting Tools (Tape Measure + Reference Underlay).

import fs from 'node:fs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeBuilding } from '../src/model.js';
import { exportBuildingToSvg } from '../src/export/visualExporter.js';
import { computeMeasurement, computeUnderlayWorldRect } from '../src/drafting/draftingTools.js';
import { CHANGELOG_ENTRIES } from '../src/changelog.js';
import { COPYRIGHT_NOTICE, LICENSE_NAME, LICENSE_TEXT } from '../src/license.js';

describe('v0.8.1 Visual Export & Drafting Tools', () => {
  test('exportBuildingToSvg renders tapered mass + integrated equilateral crown at 1:1 metric scale', () => {
    const b = normalizeBuilding({
      key: 'exp-1',
      name: 'Equilateral Landmark',
      x: 50,
      width: 60,
      tone: 'aqua-curtain',
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 44, offsetRatio: 0.5 },
        {
          key: 'z2',
          kind: 'occupied',
          floors: 12,
          floorHeight: 4,
          width: 60,
          offsetRatio: 0.5,
          taperLeftDeg: 10,
          taperRightDeg: 10,
        },
      ],
      bulkhead: { height: 6, integrateEquilateral: true, integratedFloors: 5 },
    });

    const svg = exportBuildingToSvg(b);
    assert.ok(svg.startsWith('<?xml version="1.0"'));
    assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes('<polygon points='));
    assert.ok(svg.includes('clipPath'));
    assert.equal(/NaN|undefined/.test(svg), false, 'SVG must not contain NaN or undefined coordinates');
  });

  test('computeMeasurement computes ΔX, ΔY, distance, angle, and Shift 45°/90° snapping', () => {
    const m = computeMeasurement({ x: 10, y: 20 }, { x: 40, y: 60 });
    assert.equal(m.absDx, 30);
    assert.equal(m.absDy, 40);
    assert.equal(m.distance, 50);
    assert.ok(m.angleDeg > 50 && m.angleDeg < 55);

    const snappedDiag = computeMeasurement({ x: 0, y: 0 }, { x: 42, y: 39 }, { snapAngle: true });
    assert.equal(snappedDiag.angleDeg, 45);
    assert.equal(snappedDiag.absDx, snappedDiag.absDy);

    const snappedVert = computeMeasurement({ x: 100, y: 0 }, { x: 103, y: 200 }, { snapAngle: true });
    assert.equal(snappedVert.angleDeg, 90);
    assert.equal(snappedVert.absDx, 0);
  });

  test('computeUnderlayWorldRect preserves image aspect ratio and world offsets', () => {
    const rect = computeUnderlayWorldRect({
      naturalWidth: 1600,
      naturalHeight: 800,
      heightMeters: 300,
      offsetX: -40,
      offsetY: 10,
    });
    assert.deepEqual(rect, {
      x: -40,
      yBottom: 10,
      width: 600,
      height: 300,
    });
  });

  test('About license notice and concise changelog standards', () => {
    assert.ok(COPYRIGHT_NOTICE.includes('SeniorTrend') && COPYRIGHT_NOTICE.includes('2026'));
    assert.ok(LICENSE_TEXT.includes('GNU AFFERO GENERAL PUBLIC LICENSE'));
    assert.ok(LICENSE_TEXT.includes('Version 3'));
    assert.ok(LICENSE_TEXT.includes('Section 7(b)'));
    assert.ok(LICENSE_TEXT.includes('Section 7(c)'));
    assert.ok(LICENSE_TEXT.includes('Section 7(e)'));
    assert.ok(LICENSE_TEXT.includes('SeniorTrend'));
    for (const page of ['index.html', 'ribbon.html']) {
      const html = fs.readFileSync(new URL('../' + page, import.meta.url), 'utf8');
      assert.ok(html.includes('License: ' + LICENSE_NAME), page);
    }
    const diskNotice = fs.readFileSync(new URL('../NOTICE', import.meta.url), 'utf8').trim();
    const diskLicense = fs.readFileSync(new URL('../LICENSE', import.meta.url), 'utf8').trim();
    assert.ok(LICENSE_TEXT.includes(diskNotice));
    assert.ok(LICENSE_TEXT.includes(diskLicense));
    for (const entry of CHANGELOG_ENTRIES) {
      for (const item of entry.items) {
        assert.ok(
          item.body.length <= 130,
          `Changelog item "${item.title}" in ${entry.version} exceeds concise length (${item.body.length} chars)`
        );
      }
    }
  });
});
