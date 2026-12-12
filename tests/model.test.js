import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { LIMITS, MECH_STYLES } from '../src/constants.js';
import { createDefaultSkyline } from '../src/presets.js';
import {
  createBuildingStore,
  extractZoneTemplate,
  getBulkheadRect,
  hitTestBuildings,
  normalizeBuilding,
  resolveInheritedZoneSpec,
} from '../src/model.js';

describe('model & building store', () => {
  test('multi-zone stack computes exact elevation arrays including interstitial mechanical zones', () => {
    const store = createBuildingStore([]);
    const created = store.add({
      name: '200 Vesey Street',
      x: 200,
      width: 50,
      zones: [
        { key: 'zone-1', label: 'Zone A', kind: 'lobby', floors: 1, floorHeight: 6.0 },
        { key: 'zone-2', label: 'Zone B', kind: 'occupied', floors: 10, floorHeight: 5.0 },
      ],
      bulkhead: { width: 20, height: 6.0, offsetRatio: 0.5 },
    });

    assert.equal(created.height, 56.0);
    assert.equal(created.totalHeight, 62.0);
    assert.equal(created.floors.length, 11);
    assert.equal(created.floors[0].yBottom, 0);
    assert.equal(created.floors[0].yTop, 6.0);
    assert.equal(created.floors[10].yBottom, 51.0);
    assert.equal(created.floors[10].yTop, 56.0);

    // Add a mechanical zone, then an upper occupied zone, making the mechanical zone interstitial
    const withMech = store.addZone(created.key, { kind: 'mechanical', floors: 2, floorHeight: 5.5 });
    const withUpper = store.addZone(created.key, { kind: 'occupied', floors: 8, floorHeight: 4.0 });
    assert.equal(withUpper.zones.length, 4);
    assert.equal(withUpper.hasMechanical, true);
    assert.equal(withUpper.height, 56 + 11 + 32); // 99 m exact
    assert.equal(withUpper.zoneGeometries[2].kind, 'mechanical');
    assert.equal(withUpper.zoneGeometries[2].yBottom, 56);
    assert.equal(withUpper.zoneGeometries[2].yTop, 67);
    assert.equal(withUpper.floors.filter((f) => f.isMechanical).length, 2);

    // Move mechanical zone down one slot (between Lobby and Zone B)
    const mechKey = withMech.zones[2].key;
    const moved = store.moveZone(created.key, mechKey, -1);
    assert.equal(moved.zones[1].key, mechKey);
    assert.equal(moved.zoneGeometries[1].yBottom, 6);
    assert.equal(moved.zoneGeometries[1].yTop, 17);

    // Remove mechanical zone
    const afterRemove = store.removeZone(created.key, mechKey);
    assert.equal(afterRemove.zones.length, 3);
    assert.equal(afterRemove.hasMechanical, false);
  });

  test('compulsory roof bulkhead always stays within building width and participates in hit-testing', () => {
    const store = createBuildingStore([]);
    const b = store.add({
      x: 300,
      width: 40,
      zones: [{ key: 'z1', label: 'Main', kind: 'occupied', floors: 20, floorHeight: 4.0 }],
      bulkhead: null, // Even if omitted/null, bulkhead is compulsory
    });

    assert.ok(b.bulkhead.height >= LIMITS.MIN_BULKHEAD_HEIGHT);
    assert.ok(b.bulkhead.width <= b.width - 2);

    // Shrink building width tightly (unlocked) -> bulkhead automatically clamps inside building width
    const narrow = store.update(b.key, { siteWidthLocked: false, width: 18, bulkhead: { width: 35, height: 7.0 } });
    assert.ok(narrow.bulkhead.width <= 16);

    const bhRect = getBulkheadRect(narrow);
    assert.ok(bhRect.x >= narrow.x);
    assert.ok(bhRect.x + bhRect.width <= narrow.x + narrow.width);

    // Hit-testing hits both body and bulkhead
    assert.equal(store.hitTest(bhRect.x + 2, bhRect.yBottom + 2)?.key, narrow.key);
    assert.equal(store.hitTest(bhRect.x + 2, bhRect.yTop + 2), null);
  });

  test('lobby removal and kind-conversion are blocked', () => {
    const store = createBuildingStore(createDefaultSkyline());
    const first = store.getAll()[0];
    const lobbyZone = first.zones.find((z) => z.kind === 'lobby');
    assert.ok(lobbyZone);

    assert.equal(store.removeZone(first.key, lobbyZone.key), null);
    assert.equal(store.getByKey(first.key).zones[0].kind, 'lobby');

    const afterAttempt = store.updateZone(first.key, lobbyZone.key, { kind: 'occupied', floorHeight: 8.5 });
    assert.equal(afterAttempt.zones[0].kind, 'lobby');
    assert.equal(afterAttempt.zones[0].floorHeight, 8.5);
  });

  test('mechanical floor styling supports barcode, centered bar with clamping, and louver', () => {
    assert.deepEqual([...MECH_STYLES], ['louver', 'barcode', 'bar']);
    const store = createBuildingStore([]);
    const b = store.add({ x: 100, width: 50, height: 150 });
    const withMech = store.addZone(b.key, {
      kind: 'mechanical',
      floors: 2,
      floorHeight: 6.0,
      mechStyle: 'bar',
      barWidthRatio: 0.72,
      barHeightRatio: 0.55,
    });
    const mechZone = withMech.zones[withMech.zones.length - 1];
    assert.equal(mechZone.mechStyle, 'bar');
    assert.equal(mechZone.barWidthRatio, 0.72);
    assert.equal(mechZone.barHeightRatio, 0.55);

    const clamped = store.updateZone(b.key, mechZone.key, {
      barWidthRatio: 2.5,
      barHeightRatio: 0.05,
      barcodeFacadeWidth: 25,
      barcodeLouverWidth: 0.1,
    });
    const updatedMech = clamped.zones.find((z) => z.key === mechZone.key);
    assert.equal(updatedMech.barWidthRatio, LIMITS.MAX_BAR_WIDTH_RATIO);
    assert.equal(updatedMech.barHeightRatio, LIMITS.MIN_BAR_HEIGHT_RATIO);
    assert.equal(updatedMech.barcodeFacadeWidth, LIMITS.MAX_BARCODE_FACADE_W);
    assert.equal(updatedMech.barcodeLouverWidth, LIMITS.MIN_BARCODE_LOUVER_W);

    const wtcMech = store.updateZone(b.key, mechZone.key, {
      mechStyle: 'barcode',
      floors: 1,
      floorHeight: 50.0,
      barcodeSpanRatio: 0.64,
    });
    const wtcZone = wtcMech.zones.find((z) => z.key === mechZone.key);
    assert.equal(wtcZone.floorHeight, 50.0);
    assert.equal(wtcZone.barcodeSpanRatio, 0.64);

    const clampedSpan = store.updateZone(b.key, mechZone.key, { barcodeSpanRatio: 0.05 });
    assert.equal(
      clampedSpan.zones.find((z) => z.key === mechZone.key).barcodeSpanRatio,
      LIMITS.MIN_BARCODE_SPAN_RATIO
    );

    assert.equal(wtcMech.showZoneDividers, false);
    const withDividers = store.update(b.key, { showZoneDividers: true });
    assert.equal(withDividers.showZoneDividers, true);
  });

  test('supports building heights up to 1 km (1000 m) and enforces ceiling', () => {
    const megatall = normalizeBuilding({
      key: 'mega-1',
      name: 'One Kilometre Tower',
      x: 200,
      width: 72,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 16.0 },
        { key: 'z2', kind: 'occupied', floors: 246, floorHeight: 4.0 }, // 16 + 984 = 1000m exact
      ],
    });
    assert.equal(megatall.height, 1000);

    const oversized = normalizeBuilding({
      key: 'mega-2',
      x: 300,
      width: 70,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 16.0 },
        { key: 'z2', kind: 'occupied', floors: 280, floorHeight: 4.5 }, // 1276m requested
      ],
    });
    assert.ok(oversized.height <= LIMITS.MAX_BUILDING_HEIGHT);
    assert.ok(oversized.height >= 990);
  });

  test('per-building zone inheritance, shared barcode/bar width, and per-zone dividers', () => {
    const store = createBuildingStore(createDefaultSkyline().slice(0, 2));
    const [bldgA, bldgB] = store.getAll();

    const aWithMech = store.addZone(bldgA.key, {
      kind: 'mechanical',
      floors: 4,
      floorHeight: 4.5,
      mechStyle: 'bar',
      barWidthRatio: 0.8,
      barHeightRatio: 0.3,
      dividerMode: 'both',
    });
    const aMech = aWithMech.zones.at(-1);
    assert.equal(aMech.dividerMode, 'both');
    assert.equal(aMech.barWidthRatio, 0.8);
    assert.equal(aMech.barcodeSpanRatio, 0.8, 'Barcode span length must share Centered Bar width');

    const aUpdated = store.updateZone(bldgA.key, aMech.key, { barcodeSpanRatio: 0.72 });
    const aMech2 = aUpdated.zones.find((z) => z.key === aMech.key);
    assert.equal(aMech2.barWidthRatio, 0.72);
    assert.equal(aMech2.barcodeSpanRatio, 0.72);

    const lastZoneByBuilding = { [bldgA.key]: { mechanical: extractZoneTemplate(aMech2) } };
    const lastZoneGlobal = { mechanical: extractZoneTemplate(aMech2) };
    const inheritedForB = resolveInheritedZoneSpec({
      building: bldgB,
      kind: 'mechanical',
      lastZoneByBuilding,
      lastZoneGlobal,
    });
    assert.equal(inheritedForB.floors, 4);
    assert.equal(inheritedForB.floorHeight, 4.5);
    assert.equal(inheritedForB.barWidthRatio, 0.72);
    assert.equal(inheritedForB.barcodeSpanRatio, 0.72);
    assert.equal(inheritedForB.dividerMode, 'both');

    lastZoneByBuilding[bldgA.key].occupied = { floors: 12, floorHeight: 3.6, dividerMode: 'none' };
    lastZoneByBuilding[bldgB.key] = { occupied: { floors: 4, floorHeight: 4.0, dividerMode: 'top' } };
    lastZoneGlobal.occupied = { floors: 12, floorHeight: 3.6, dividerMode: 'none' };
    const inheritedOccB = resolveInheritedZoneSpec({
      building: bldgB,
      kind: 'occupied',
      lastZoneByBuilding,
      lastZoneGlobal,
    });
    assert.equal(inheritedOccB.floors, 4);
    assert.equal(inheritedOccB.floorHeight, 4.0);
    assert.equal(inheritedOccB.dividerMode, 'top');
  });

  test('enforces 100-building cap and prioritizes foreground over background in hitTest', () => {
    const initial = Array.from({ length: 100 }, (_, i) => ({
      key: `b-${i}`,
      name: `Tower ${i + 1}`,
      x: i * 40,
      width: 30,
      height: 100,
    }));
    const store = createBuildingStore(initial);
    assert.equal(store.getAll().length, 100);
    assert.equal(store.add({ name: 'Overflow Tower' }), null);

    const overlapStore = createBuildingStore([
      { key: 'bg-1', name: 'Back', x: 100, width: 50, height: 150, layer: 'background' },
      { key: 'fg-1', name: 'Front', x: 100, width: 50, height: 150, layer: 'foreground' },
    ]);
    assert.equal(overlapStore.hitTest(120, 80)?.key, 'fg-1');
  });

  test('precomputes per-zone horizontal envelopes, segments, voids, and segment-aware hitTest', () => {
    const b = normalizeBuilding({
      key: 'env-1',
      x: 100,
      width: 60,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8.0 },
        { key: 'z2', kind: 'occupied', floors: 10, floorHeight: 4.0 },
      ],
    });

    for (const zoneGeometry of b.zoneGeometries) {
      assert.equal(zoneGeometry.xLeft, 100);
      assert.equal(zoneGeometry.xRight, 160);
      assert.equal(zoneGeometry.width, 60);
      assert.deepEqual(zoneGeometry.segments, [{ xLeft: 100, xRight: 160, width: 60 }]);
      assert.deepEqual(zoneGeometry.voids, []);
    }
    assert.equal(b.floors[0].xLeft, 100);
    assert.equal(b.floors[0].xRight, 160);

    // Simulate a future open-air sky-garden cutout (two solid perimeter segments with a center void)
    const stepped = {
      ...b,
      zoneGeometries: [
        b.zoneGeometries[0],
        {
          ...b.zoneGeometries[1],
          xLeft: 110,
          xRight: 150,
          width: 40,
          segments: [
            { xLeft: 110, xRight: 122, width: 12 },
            { xLeft: 138, xRight: 150, width: 12 },
          ],
          voids: [{ xLeft: 122, xRight: 138, width: 16, kind: 'sky-garden' }],
        },
      ],
    };

    // Hits solid left segment, misses center open-air void, hits solid right segment, misses setback air
    assert.equal(hitTestBuildings([stepped], 115, 20)?.key, 'env-1');
    assert.equal(hitTestBuildings([stepped], 130, 20), null);
    assert.equal(hitTestBuildings([stepped], 145, 20)?.key, 'env-1');
    assert.equal(hitTestBuildings([stepped], 104, 20), null);
    // Bulkhead anchors inside top zone's narrower [110, 150] envelope
    const bulkhead = getBulkheadRect(stepped);
    assert.ok(bulkhead.x >= 110 && bulkhead.x + bulkhead.width <= 150);
  });

  test('1 km ceiling clamps only the edited/added zone without truncating or deleting upper zones', () => {
    const store = createBuildingStore([
      {
        key: 'ceil-1',
        name: 'Ceiling Guard Tower',
        x: 100,
        width: 50,
        zones: [
          { key: 'z-lobby', kind: 'lobby', floors: 1, floorHeight: 10 },
          { key: 'z-mid', kind: 'occupied', floors: 100, floorHeight: 4 }, // 400m
          { key: 'z-top', kind: 'occupied', floors: 120, floorHeight: 4 }, // 480m -> total 890m
        ],
      },
    ]);
    // Expanding z-mid to 200 floors (800m) would push total to 1290m; only z-mid should clamp, z-top stays 120 floors!
    const updated = store.updateZone('ceil-1', 'z-mid', { floors: 200 });
    assert.equal(updated.zones.length, 3);
    assert.equal(updated.zones[2].key, 'z-top');
    assert.equal(updated.zones[2].floors, 120);
    assert.ok(updated.height <= LIMITS.MAX_BUILDING_HEIGHT);

    // At 1000m, addZone returns null instead of silently dropping existing zones
    const maxed = store.updateZone('ceil-1', 'z-mid', { floors: 127, floorHeight: 4.0 });
    assert.equal(maxed.zones.length, 3);
    assert.equal(store.addZone('ceil-1', { kind: 'occupied', floors: 10, floorHeight: 4.0 }), null);
    assert.equal(store.getByKey('ceil-1').zones.length, 3);
  });

  test('normalizeZone preserves unknownKind fallback and store.add preserves showZoneDividers & Lobby index-0', () => {
    const unknown = normalizeBuilding({
      key: 'unk-1',
      name: 'Future Tower',
      x: 50,
      width: 40,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8 },
        { key: 'z2', kind: 'sky-garden', floors: 2, floorHeight: 5 },
      ],
    });
    assert.equal(unknown.zones[1].kind, 'occupied');
    assert.equal(unknown.zones[1].unknownKind, 'sky-garden');
    assert.equal(unknown.zones[0].unknownKind, undefined);

    const store = createBuildingStore([]);
    const added = store.add({ name: 'Divider Tower', showZoneDividers: true });
    assert.equal(added.showZoneDividers, true);
    const withInsert = store.addZone(added.key, { kind: 'occupied', floors: 4, floorHeight: 4 }, 0);
    assert.equal(withInsert.zones[0].kind, 'lobby');
  });
});
