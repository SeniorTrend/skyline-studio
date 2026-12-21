// Unit tests for v0.8.0 Architectural Massing & Smart Canvas rules:
// - 200m Site Width, Site Width Lock, auto-expansion
// - #36 Zone Width & Alignment Inheritance (no default cantilever, Lobby undercut exemption)
// - computeStructureMetrics (Largest Structural Width, setbacks)
// - Context-aware width handle targeting & Smart Guide X snapping

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  LIMITS,
  computeBuildingFloors,
  computeBuildingMetrics,
  computeStructureMetrics,
  createBuildingStore,
  getBulkheadRect,
  getTaperGroupResolvedAngle,
  hitTestBuildings,
  normalizeBuilding,
  resolveInheritedZoneWidthAndAlign,
} from '../src/model.js';
import { exportSavefileToXml, serializeBuildingForSave } from '../src/storage.js';
import {
  computeResizeHandlePatch,
  computeSmartSnapX,
  resolveWidthDragTarget,
} from '../src/interaction/resizeHandles.js';

describe('v0.8.0 Architectural Massing & Site Width Lock', () => {
  test('supports 200m Site Width, blocks shrinking below bulk when locked, and allows shrinking when unlocked', () => {
    const store = createBuildingStore([
      {
        key: 'm1',
        name: 'Mega Lot Tower',
        x: 100,
        width: 180,
        zones: [
          { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 120 },
          { key: 'z2', kind: 'occupied', floors: 20, floorHeight: 4, width: 120 },
        ],
      },
    ]);

    assert.equal(LIMITS.MAX_WIDTH, 200);
    assert.equal(store.getByKey('m1').siteWidthLocked, true);

    // Locked: expanding up to 200m works freely
    const expanded = store.update('m1', { width: 200 });
    assert.equal(expanded.width, 200);

    // Locked: shrinking below largest structural width (120m) clamps at 120m
    const blockedShrink = store.update('m1', { width: 90 });
    assert.equal(blockedShrink.width, 120);
    assert.equal(blockedShrink.zones[1].width, 120);

    // Unlocked: shrinking to 90m shrinks site AND clamps zones to 90m
    const unlockedShrink = store.update('m1', { siteWidthLocked: false, width: 90 });
    assert.equal(unlockedShrink.siteWidthLocked, false);
    assert.equal(unlockedShrink.width, 90);
    assert.equal(unlockedShrink.zones[1].width, 90);
  });

  test('widening a zone beyond current Site Width auto-expands Site Width up to 200m', () => {
    const store = createBuildingStore([
      {
        key: 'm2',
        name: 'Auto Expand Tower',
        x: 50,
        width: 80,
        zones: [
          { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 80 },
          { key: 'z2', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
        ],
      },
    ]);

    const widened = store.updateZone('m2', 'z2', { width: 165 });
    assert.equal(widened.width, 165);
    assert.equal(widened.zones[1].width, 165);

    const capped = store.updateZone('m2', 'z2', { width: 260 });
    assert.equal(capped.width, 200);
    assert.equal(capped.zones[1].width, 200);
  });

  test('#36 zone width & alignment inheritance caps at zone below (no default cantilever) with Lobby undercut exemption', () => {
    const store = createBuildingStore([
      {
        key: 'm3',
        name: 'Setback Tower',
        x: 0,
        width: 120,
        zones: [
          { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 },
          { key: 'z2', kind: 'occupied', floors: 10, floorHeight: 4, width: 100, offsetRatio: 0.5 },
        ],
      },
    ]);
    const b = store.getByKey('m3');

    // Last created zone was 120m, but zone below is 100m -> capped to 100m!
    const res = resolveInheritedZoneWidthAndAlign({
      building: b,
      lastCreatedZone: { width: 120, offsetRatio: 0.5 },
    });
    assert.equal(res.width, 100);
    assert.equal(res.capped, true);
    assert.equal(res.capWidth, 100);

    // Lobby undercut exemption: if only Lobby (60m) exists on a 120m site, new zone caps at 120m, not 60m
    const lobbyOnlyStore = createBuildingStore([
      {
        key: 'm4',
        name: 'One Taikoo Style',
        x: 0,
        width: 120,
        zones: [{ key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 }],
      },
    ]);
    const aboveLobby = resolveInheritedZoneWidthAndAlign({
      building: lobbyOnlyStore.getByKey('m4'),
      lastCreatedZone: { width: 100, offsetRatio: 0.5 },
    });
    assert.equal(aboveLobby.width, 100);
    assert.equal(aboveLobby.capped, false);
  });

  test('computeStructureMetrics & context-aware width handle targeting (#17-#19, #26-#29)', () => {
    const store = createBuildingStore([
      {
        key: 'm5',
        name: 'Stepped Tower',
        x: 100,
        width: 100,
        zones: [
          { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 100 },
          { key: 'z2', kind: 'occupied', floors: 15, floorHeight: 4, width: 80 },
          { key: 'z3', kind: 'occupied', floors: 10, floorHeight: 4, width: 60 },
        ],
      },
    ]);
    const b = store.getByKey('m5');
    const struct = computeStructureMetrics(b);
    assert.equal(struct.largestStructuralWidth, 100);
    assert.equal(struct.hasSetbacks, true);
    assert.equal(struct.setbackCount, 1);

    // General sub-tab -> Site drag
    assert.deepEqual(resolveWidthDragTarget(b, { activeTab: 'general', highlightedZoneKey: 'z2' }), {
      mode: 'site',
      zoneKey: null,
    });
    // Structure sub-tab with highlighted zone -> that zone
    assert.deepEqual(resolveWidthDragTarget(b, { activeTab: 'structure', highlightedZoneKey: 'z2' }), {
      mode: 'zone',
      zoneKey: 'z2',
    });
    // Structure sub-tab with setbacks & no highlight -> highest occupied/mech zone (z3)
    assert.deepEqual(resolveWidthDragTarget(b, { activeTab: 'structure', highlightedZoneKey: null }), {
      mode: 'zone',
      zoneKey: 'z3',
    });

    // Site drag patch when locked respects largestStructuralWidth
    const lockedPatch = computeResizeHandlePatch(
      {
        handleKind: 'resize-width-right',
        buildingKey: b.key,
        widthDragTarget: { mode: 'site', zoneKey: null },
        initial: b,
      },
      { x: 150, y: 40 }
    );
    assert.equal(lockedPatch.type, 'building');
    assert.equal(lockedPatch.patch.width, 100);
  });

  test('computeSmartSnapX snaps to neighbor edge and 10m standard gap', () => {
    const b1 = { key: 'b1', x: 100, width: 50, hidden: false };
    const b2 = { key: 'b2', x: 200, width: 40, hidden: false };

    // Candidate 161.5 is within 3m of 150 + 10 = 160 (10m gap)
    const gapSnap = computeSmartSnapX(b2, 161.5, [b1, b2]);
    assert.equal(gapSnap.x, 160);
    assert.equal(gapSnap.guides.length, 1);
    assert.equal(gapSnap.guides[0].label, '10 m gap');

    // Candidate 151 is within 3m of flush right edge (150)
    const flushSnap = computeSmartSnapX(b2, 151, [b1, b2]);
    assert.equal(flushSnap.x, 150);
    assert.equal(flushSnap.guides[0].label, '0 m');
  });
});

describe('v0.8.1 Tapering, Bearing Guard & Integrated Equilateral Bulkhead', () => {
  test('supports asymmetric L/R taper angles, outward flare clamping, and 4m pinch guard on regular zones', () => {
    const b = normalizeBuilding({
      key: 'tap-1',
      name: 'Tapered Tower',
      x: 100,
      width: 100,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 80, offsetRatio: 0.5 },
        {
          key: 'z2',
          kind: 'occupied',
          floors: 20,
          floorHeight: 5,
          width: 80,
          offsetRatio: 0.5,
          taperLeftDeg: -20, // flares outward (-), capped by site edge (100)
          taperRightDeg: 45, // pinches strongly inward (+)
        },
      ],
    });
    const zm2 = b.zoneGeometries[1];
    assert.equal(zm2.taperLeftDeg, -20);
    assert.equal(zm2.taperRightDeg, 45);
    assert.equal(zm2.baseWidth, 80);
    // Outward flare clamped at site left boundary (x=100)
    assert.equal(zm2.topLeft, 100);
    assert.ok(zm2.topWidth >= 4, 'regular zone must not pinch below 4m');

    // Extreme symmetric inward pinch stops cleanly at 4m
    const extremePinch = normalizeBuilding({
      key: 'tap-2',
      name: 'Needle Tower',
      x: 0,
      width: 40,
      zones: [
        {
          key: 'z1',
          kind: 'occupied',
          floors: 20,
          floorHeight: 4,
          width: 40,
          taperLeftDeg: 45,
          taperRightDeg: 45,
        },
      ],
    });
    assert.equal(extremePinch.zoneGeometries[0].topWidth, 4);
    assert.equal(computeStructureMetrics(extremePinch).hasTaper, true);
    assert.deepEqual(
      resolveWidthDragTarget(extremePinch, { activeTab: 'structure', highlightedZoneKey: null }),
      { mode: 'zone', zoneKey: 'z1' }
    );
  });

  test('prevents disconnected floating zones via structural bearing guard and inherits from below top envelope', () => {
    const b = normalizeBuilding({
      key: 'bear-1',
      name: 'Cantilevered Taper',
      x: 0,
      width: 140,
      zones: [
        { key: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 120, offsetRatio: 0.5 },
        {
          key: 'z2',
          kind: 'occupied',
          floors: 25,
          floorHeight: 4,
          width: 120,
          offsetRatio: 0.5,
          taperLeftDeg: 0,
          taperRightDeg: 45, // right side tapers sharply leftward, leaving small top on left side
        },
        {
          key: 'z3',
          kind: 'occupied',
          floors: 10,
          floorHeight: 4,
          width: 30,
          offsetRatio: 1.0, // user tried to place far right -> must clamp back to overlap z2.topRight!
        },
      ],
    });
    const zm2 = b.zoneGeometries[1];
    const zm3 = b.zoneGeometries[2];
    const overlap = Math.min(zm3.baseRight, zm2.topRight) - Math.max(zm3.baseLeft, zm2.topLeft);
    assert.ok(
      overlap >= Math.min(LIMITS.MIN_BEARING_OVERLAP, zm3.baseWidth, zm2.topWidth) - 0.05,
      `expected structural bearing overlap >= 8m, got ${overlap}`
    );

    // #36 inheritance caps width at topWidth of tapered zone below (not its wider base)
    const inherited = resolveInheritedZoneWidthAndAlign({
      building: { ...b, zoneGeometries: [zm2], zones: [b.zones[1]] },
      lastCreatedZone: { width: 100, offsetRatio: 0.5 },
    });
    assert.equal(inherited.width, zm2.topWidth);
    assert.equal(inherited.capped, true);

    // Lobby undercut exemption still allows upper zone wider than Lobby
    const lobbyB = normalizeBuilding({
      key: 'lob-1',
      name: 'Taikoo Undercut',
      x: 0,
      width: 100,
      zones: [
        { key: 'l1', kind: 'lobby', floors: 1, floorHeight: 10, width: 40, offsetRatio: 0.5 },
        { key: 'o1', kind: 'occupied', floors: 10, floorHeight: 4, width: 90, offsetRatio: 0.5 },
      ],
    });
    assert.equal(lobbyB.zoneGeometries[1].baseWidth, 90);
    assert.equal(lobbyB.zoneGeometries[0].baseWidth, 40);
  });

  test('bulkhead supports 0m triangular apex and Integrate Equilateral absorbing n floors with counterpart clamp', () => {
    const bApex = normalizeBuilding({
      key: 'bh-apex',
      name: 'Apex Crown',
      x: 0,
      width: 60,
      zones: [
        { key: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 },
        { key: 'o1', kind: 'occupied', floors: 15, floorHeight: 4, width: 60 },
      ],
      bulkhead: { width: 30, height: 12, offsetRatio: 0.5, apexTriangle: true },
    });
    const rectApex = getBulkheadRect(bApex);
    assert.equal(rectApex.topWidth, 0);
    assert.equal(rectApex.isTriangle, true);

    // Integrated Equilateral crown absorbing excessive floors gets clamped to topZone.floors - 1
    const bInt = normalizeBuilding({
      key: 'bh-eq',
      name: 'Triangle Crown Tower',
      x: 0,
      width: 50,
      zones: [
        { key: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 50 },
        { key: 'o1', kind: 'occupied', floors: 12, floorHeight: 4, width: 50 },
      ],
      bulkhead: { height: 6, integrateEquilateral: true, integratedFloors: 99 },
    });
    assert.equal(bInt.bulkhead.integratedFloors, 11, 'integratedFloors must clamp to topZone.floors - 1');
    const rectEq = getBulkheadRect(bInt);
    assert.equal(rectEq.isIntegrated, true);
    assert.equal(rectEq.topWidth, 0);
    assert.equal(rectEq.yBottom, 8 + 4, 'base of integrated crown leaves 1 unabsorbed floor above lobby');
    assert.equal(bInt.floors.length, 13, 'floor counts must stay preserved');
    assert.equal(
      computeBuildingMetrics(bInt).architecturalHeight,
      Number((bInt.height + bInt.bulkhead.height).toFixed(2))
    );

    // Hit-testing ignores cut-away top corner outside sloped integrated triangle
    assert.equal(hitTestBuildings([bInt], 1, bInt.height - 1), null);
    assert.equal(hitTestBuildings([bInt], 25, bInt.height + 2)?.key, 'bh-eq');
  });

  test('Taper Sets create continuous 1-degree symmetric multi-zone slope with Lobby include/exclude toggle', () => {
    const store = createBuildingStore([
      {
        key: 'tg-b1',
        name: 'Continuous 5-Zone Tower',
        x: 0,
        width: 80,
        zones: [
          { key: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 80 },
          { key: 'z1', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
          { key: 'z2', kind: 'mechanical', floors: 1, floorHeight: 6, width: 80 },
          { key: 'z3', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
          { key: 'z4', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
          { key: 'z5', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
        ],
      },
    ]);

    store.addTaperGroup('tg-b1', {
      key: 'set-a',
      name: 'Set A (1°)',
      mode: 'angle',
      symmetric: true,
      taperLeftDeg: 1,
      followBelow: true,
    });
    const aboveLobby = store.assignTaperGroupToZones('tg-b1', 'set-a', { includeLobby: false });
    assert.equal(aboveLobby.zoneGeometries[0].taperLeftDeg, 0, 'Lobby stays vertical when excluded');
    for (let zoneIndex = 1; zoneIndex < aboveLobby.zoneGeometries.length; zoneIndex++) {
      const zoneGeometry = aboveLobby.zoneGeometries[zoneIndex];
      assert.equal(zoneGeometry.taperLeftDeg, 1);
      assert.equal(zoneGeometry.taperRightDeg, 1);
      if (zoneIndex > 1) {
        const prev = aboveLobby.zoneGeometries[zoneIndex - 1];
        assert.equal(zoneGeometry.baseLeft, prev.topLeft, `Zone ${zoneIndex} baseLeft flush-joins below topLeft`);
        assert.equal(zoneGeometry.baseRight, prev.topRight, `Zone ${zoneIndex} baseRight flush-joins below topRight`);
      }
    }

    // Adding floors to Zone 1 automatically reflows Zones 2..5 seamlessly
    const reflowed = store.updateZone('tg-b1', 'z1', { floors: 15 });
    for (let zoneIndex = 2; zoneIndex < reflowed.zoneGeometries.length; zoneIndex++) {
      assert.equal(reflowed.zoneGeometries[zoneIndex].baseLeft, reflowed.zoneGeometries[zoneIndex - 1].topLeft);
      assert.equal(reflowed.zoneGeometries[zoneIndex].baseRight, reflowed.zoneGeometries[zoneIndex - 1].topRight);
    }

    // Reassigning with includeLobby: true makes Lobby taper seamlessly too
    const withLobby = store.assignTaperGroupToZones('tg-b1', 'set-a', { includeLobby: true });
    assert.equal(withLobby.zoneGeometries[0].taperLeftDeg, 1);
    assert.equal(withLobby.zoneGeometries[1].baseLeft, withLobby.zoneGeometries[0].topLeft);
  });

  test('short occupied and mechanical zones use the same slope as one uninterrupted taper', () => {
    const profile = { width: 59, floorHeight: 3.4, taperGroupKey: 'upper' };
    const base = { kind: 'occupied', width: 59, floors: 60, floorHeight: 4 };
    const build = zones => normalizeBuilding({
      x: 468.1, width: 63.8,
      taperGroups: [{ key: 'upper', taperLeftDeg: 1 }],
      zones: [base, ...zones, { ...base, width: 42, floors: 1 }],
    });
    const split = build(Array.from({ length: 48 }, (_, i) => ({
      ...profile, kind: i % 3 ? 'occupied' : 'mechanical', floors: 1,
    })));
    const single = build([{ ...profile, kind: 'occupied', floors: 48 }]);
    const edges = b => b.floors.map(f => [f.xLeft, f.xRight, f.topLeft, f.topRight]);
    assert.deepEqual(edges(split), edges(single));
    assert.equal(split.zoneGeometries.at(-1).width, 42);
  });

  test('a taper stops at an explicit restart, angle change or structural limit', () => {
    const zone = { kind: 'occupied', width: 40, floors: 1, floorHeight: 4, taperLeftDeg: 1, followBelow: true };
    const tower = normalizeBuilding({
      width: 60,
      zones: [
        { ...zone, followBelow: false }, zone,
        { ...zone, followBelow: false, width: 30 }, zone,
        { ...zone, taperLeftDeg: 2 },
        { ...zone, floors: 100, taperLeftDeg: 20, taperRightDeg: 20 },
      ],
    });
    assert.deepEqual(tower.zoneGeometries.map(z => z.taperStartIndex), [0, 0, 2, 2, 4, null]);
    assert.equal(tower.zoneGeometries.at(-1).topWidth, LIMITS.MIN_ZONE_TOP_WIDTH);
  });

  test('each fitted Taper Set uses its own first width and member heights without changing the input', () => {
    const tower = normalizeBuilding({
      x: 0, width: 80,
      taperGroups: [
        { key: 'lower', mode: 'targetTopWidth', targetTopWidth: 60 },
        { key: 'upper', mode: 'targetTopWidth', targetTopWidth: 30 },
      ],
      zones: [
        { kind: 'lobby', floors: 1, floorHeight: 8 },
        { kind: 'occupied', width: 80, floors: 10, floorHeight: 4, taperGroupKey: 'lower' },
        { kind: 'mechanical', floors: 2, floorHeight: 5, taperGroupKey: 'lower' },
        { kind: 'occupied', width: 50, floors: 15, floorHeight: 4, taperGroupKey: 'upper' },
        { kind: 'occupied', floors: 10, floorHeight: 4, taperGroupKey: 'upper' },
      ],
    });
    const groups = Object.freeze(tower.taperGroups.map(group => Object.freeze({ ...group })));
    const solve = zones => computeBuildingFloors(zones, [], tower, null, groups).zoneGeometries;
    const first = solve(tower.zones);
    assert.deepEqual(first.slice(1).map(zone => zone.taperLeftDeg), [11.31, 11.31, 5.71, 5.71]);
    assert.deepEqual(first.slice(1).map(zone => zone.effectiveFollowBelow), [false, true, false, true]);
    const changed = solve(tower.zones.with(1, { ...tower.zones[1], width: 70 }));
    assert.equal(changed[1].taperLeftDeg, 5.71);
    assert.deepEqual(changed.slice(3), first.slice(3));
    assert.deepEqual(solve(tower.zones), first);
  });

  test('Taper Sets Fit-to-Top-Width mode, stacked Taper Sets, and store/XML round-trip', () => {
    const store = createBuildingStore([
      {
        key: 'tg-b2',
        name: 'Target Width & Dual Sets',
        x: 0,
        width: 80,
        taperGroups: [
          {
            key: 'set-fit',
            name: 'Fit 30m',
            mode: 'targetTopWidth',
            targetTopWidth: 30,
            followBelow: true,
          },
          {
            key: 'set-steep',
            name: 'Steep Crown',
            mode: 'angle',
            symmetric: true,
            taperLeftDeg: 4,
            followBelow: true,
          },
        ],
        zones: [
          { key: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 },
          { key: 'z1', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupKey: 'set-fit' },
          { key: 'z2', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupKey: 'set-fit' },
          { key: 'z3', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupKey: 'set-fit' },
          { key: 'z4', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupKey: 'set-fit' },
          { key: 'z5', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupKey: 'set-fit' },
        ],
      },
    ]);

    const fitted = store.getByKey('tg-b2');
    const lastZm = fitted.zoneGeometries[fitted.zoneGeometries.length - 1];
    assert.equal(lastZm.topWidth, 30);
    const solved = getTaperGroupResolvedAngle(fitted, 'set-fit');
    assert.ok(solved.leftDeg > 4 && solved.leftDeg < 5);

    // Assign upper 2 zones to a second stacked Taper Set with Follow Below
    store.updateZone('tg-b2', 'z4', { taperGroupKey: 'set-steep', followBelow: true });
    store.updateZone('tg-b2', 'z5', { taperGroupKey: 'set-steep' });
    const stacked = store.getByKey('tg-b2');
    assert.equal(stacked.zoneGeometries[4].taperLeftDeg, 4);
    assert.equal(stacked.zoneGeometries[4].baseLeft, stacked.zoneGeometries[3].topLeft);
    assert.equal(stacked.zoneGeometries[5].baseLeft, stacked.zoneGeometries[4].topLeft);

    // Serialize + XML export includes taperGroups
    const serialized = serializeBuildingForSave(stacked);
    assert.equal(serialized.taperGroups.length, 2);
    const xml = exportSavefileToXml({
      name: 'Test',
      updatedAt: '2026-12-12T00:00:00Z',
      config: {
        randomConfig: {
          count: 1,
          minHeight: 50,
          maxHeight: 400,
          distribution: 'normal',
          mean: 195,
          stdDev: 85,
          includeBackgroundLayer: false,
          seed: '1',
        },
      },
      buildings: [stacked],
    });
    assert.ok(xml.includes('<taperGroups>') && xml.includes('taperGroupId="set-steep"'));

    // Removing a Taper Set cleanly clears zone references
    const afterRemove = store.removeTaperGroup('tg-b2', 'set-steep');
    assert.equal(afterRemove.taperGroups.length, 1);
    assert.equal(afterRemove.zones[4].taperGroupKey, null);
  });
});
