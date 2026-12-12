// Unit tests for v0.8.0 Architectural Massing & Smart Canvas rules:
// - 200m Site Width, Site Width Lock, auto-expansion
// - #36 Zone Width & Alignment Inheritance (no default cantilever, Lobby undercut exemption)
// - computeStructureMetrics (Largest Structural Width, setbacks)
// - Context-aware width handle targeting & Smart Guide X snapping

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  LIMITS,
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
        id: 'm1',
        name: 'Mega Lot Tower',
        x: 100,
        width: 180,
        zones: [
          { id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 120 },
          { id: 'z2', kind: 'occupied', floors: 20, floorHeight: 4, width: 120 },
        ],
      },
    ]);

    assert.equal(LIMITS.MAX_WIDTH, 200);
    assert.equal(store.getById('m1').siteWidthLocked, true);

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
        id: 'm2',
        name: 'Auto Expand Tower',
        x: 50,
        width: 80,
        zones: [
          { id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 80 },
          { id: 'z2', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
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
        id: 'm3',
        name: 'Setback Tower',
        x: 0,
        width: 120,
        zones: [
          { id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 },
          { id: 'z2', kind: 'occupied', floors: 10, floorHeight: 4, width: 100, offsetRatio: 0.5 },
        ],
      },
    ]);
    const b = store.getById('m3');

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
        id: 'm4',
        name: 'One Taikoo Style',
        x: 0,
        width: 120,
        zones: [{ id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 }],
      },
    ]);
    const aboveLobby = resolveInheritedZoneWidthAndAlign({
      building: lobbyOnlyStore.getById('m4'),
      lastCreatedZone: { width: 100, offsetRatio: 0.5 },
    });
    assert.equal(aboveLobby.width, 100);
    assert.equal(aboveLobby.capped, false);
  });

  test('computeStructureMetrics & context-aware width handle targeting (#17-#19, #26-#29)', () => {
    const store = createBuildingStore([
      {
        id: 'm5',
        name: 'Stepped Tower',
        x: 100,
        width: 100,
        zones: [
          { id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 100 },
          { id: 'z2', kind: 'occupied', floors: 15, floorHeight: 4, width: 80 },
          { id: 'z3', kind: 'occupied', floors: 10, floorHeight: 4, width: 60 },
        ],
      },
    ]);
    const b = store.getById('m5');
    const struct = computeStructureMetrics(b);
    assert.equal(struct.largestStructuralWidth, 100);
    assert.equal(struct.hasSetbacks, true);
    assert.equal(struct.setbackCount, 1);

    // General sub-tab -> Site drag
    assert.deepEqual(resolveWidthDragTarget(b, { activeTab: 'general', highlightedZoneId: 'z2' }), {
      mode: 'site',
      zoneId: null,
    });
    // Structure sub-tab with highlighted zone -> that zone
    assert.deepEqual(resolveWidthDragTarget(b, { activeTab: 'structure', highlightedZoneId: 'z2' }), {
      mode: 'zone',
      zoneId: 'z2',
    });
    // Structure sub-tab with setbacks & no highlight -> highest occupied/mech zone (z3)
    assert.deepEqual(resolveWidthDragTarget(b, { activeTab: 'structure', highlightedZoneId: null }), {
      mode: 'zone',
      zoneId: 'z3',
    });

    // Site drag patch when locked respects largestStructuralWidth
    const lockedPatch = computeResizeHandlePatch(
      {
        handleKind: 'resize-width-right',
        buildingId: b.id,
        widthDragTarget: { mode: 'site', zoneId: null },
        initial: b,
      },
      { x: 150, y: 40 }
    );
    assert.equal(lockedPatch.type, 'building');
    assert.equal(lockedPatch.patch.width, 100);
  });

  test('computeSmartSnapX snaps to neighbor edge and 10m standard gap', () => {
    const b1 = { id: 'b1', x: 100, width: 50, hidden: false };
    const b2 = { id: 'b2', x: 200, width: 40, hidden: false };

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
      id: 'tap-1',
      name: 'Tapered Tower',
      x: 100,
      width: 100,
      zones: [
        { id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 80, offsetRatio: 0.5 },
        {
          id: 'z2',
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
    const zm2 = b.zoneMetrics[1];
    assert.equal(zm2.taperLeftDeg, -20);
    assert.equal(zm2.taperRightDeg, 45);
    assert.equal(zm2.baseWidth, 80);
    // Outward flare clamped at site left boundary (x=100)
    assert.equal(zm2.topLeft, 100);
    assert.ok(zm2.topWidth >= 4, 'regular zone must not pinch below 4m');

    // Extreme symmetric inward pinch stops cleanly at 4m
    const extremePinch = normalizeBuilding({
      id: 'tap-2',
      name: 'Needle Tower',
      x: 0,
      width: 40,
      zones: [
        {
          id: 'z1',
          kind: 'occupied',
          floors: 20,
          floorHeight: 4,
          width: 40,
          taperLeftDeg: 45,
          taperRightDeg: 45,
        },
      ],
    });
    assert.equal(extremePinch.zoneMetrics[0].topWidth, 4);
    assert.equal(computeStructureMetrics(extremePinch).hasTaper, true);
    assert.deepEqual(
      resolveWidthDragTarget(extremePinch, { activeTab: 'structure', highlightedZoneId: null }),
      { mode: 'zone', zoneId: 'z1' }
    );
  });

  test('prevents disconnected floating zones via structural bearing guard and inherits from below top envelope', () => {
    const b = normalizeBuilding({
      id: 'bear-1',
      name: 'Cantilevered Taper',
      x: 0,
      width: 140,
      zones: [
        { id: 'z1', kind: 'lobby', floors: 1, floorHeight: 8, width: 120, offsetRatio: 0.5 },
        {
          id: 'z2',
          kind: 'occupied',
          floors: 25,
          floorHeight: 4,
          width: 120,
          offsetRatio: 0.5,
          taperLeftDeg: 0,
          taperRightDeg: 45, // right side tapers sharply leftward, leaving small top on left side
        },
        {
          id: 'z3',
          kind: 'occupied',
          floors: 10,
          floorHeight: 4,
          width: 30,
          offsetRatio: 1.0, // user tried to place far right -> must clamp back to overlap z2.topRight!
        },
      ],
    });
    const zm2 = b.zoneMetrics[1];
    const zm3 = b.zoneMetrics[2];
    const overlap = Math.min(zm3.baseRight, zm2.topRight) - Math.max(zm3.baseLeft, zm2.topLeft);
    assert.ok(
      overlap >= Math.min(LIMITS.MIN_BEARING_OVERLAP, zm3.baseWidth, zm2.topWidth) - 0.05,
      `expected structural bearing overlap >= 8m, got ${overlap}`
    );

    // #36 inheritance caps width at topWidth of tapered zone below (not its wider base)
    const inherited = resolveInheritedZoneWidthAndAlign({
      building: { ...b, zoneMetrics: [zm2], zones: [b.zones[1]] },
      lastCreatedZone: { width: 100, offsetRatio: 0.5 },
    });
    assert.equal(inherited.width, zm2.topWidth);
    assert.equal(inherited.capped, true);

    // Lobby undercut exemption still allows upper zone wider than Lobby
    const lobbyB = normalizeBuilding({
      id: 'lob-1',
      name: 'Taikoo Undercut',
      x: 0,
      width: 100,
      zones: [
        { id: 'l1', kind: 'lobby', floors: 1, floorHeight: 10, width: 40, offsetRatio: 0.5 },
        { id: 'o1', kind: 'occupied', floors: 10, floorHeight: 4, width: 90, offsetRatio: 0.5 },
      ],
    });
    assert.equal(lobbyB.zoneMetrics[1].baseWidth, 90);
    assert.equal(lobbyB.zoneMetrics[0].baseWidth, 40);
  });

  test('bulkhead supports 0m triangular apex and Integrate Equilateral absorbing n floors with counterpart clamp', () => {
    const bApex = normalizeBuilding({
      id: 'bh-apex',
      name: 'Apex Crown',
      x: 0,
      width: 60,
      zones: [
        { id: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 },
        { id: 'o1', kind: 'occupied', floors: 15, floorHeight: 4, width: 60 },
      ],
      bulkhead: { width: 30, height: 12, offsetRatio: 0.5, apexTriangle: true },
    });
    const rectApex = getBulkheadRect(bApex);
    assert.equal(rectApex.topWidth, 0);
    assert.equal(rectApex.isTriangle, true);

    // Integrated Equilateral crown absorbing excessive floors gets clamped to topZone.floors - 1
    const bInt = normalizeBuilding({
      id: 'bh-eq',
      name: 'Triangle Crown Tower',
      x: 0,
      width: 50,
      zones: [
        { id: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 50 },
        { id: 'o1', kind: 'occupied', floors: 12, floorHeight: 4, width: 50 },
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
    assert.equal(hitTestBuildings([bInt], 25, bInt.height + 2)?.id, 'bh-eq');
  });

  test('Taper Sets create continuous 1-degree symmetric multi-zone slope with Lobby include/exclude toggle', () => {
    const store = createBuildingStore([
      {
        id: 'tg-b1',
        name: 'Continuous 5-Zone Tower',
        x: 0,
        width: 80,
        zones: [
          { id: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 80 },
          { id: 'z1', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
          { id: 'z2', kind: 'mechanical', floors: 1, floorHeight: 6, width: 80 },
          { id: 'z3', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
          { id: 'z4', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
          { id: 'z5', kind: 'occupied', floors: 10, floorHeight: 4, width: 80 },
        ],
      },
    ]);

    store.addTaperGroup('tg-b1', {
      id: 'set-a',
      name: 'Set A (1°)',
      mode: 'angle',
      symmetric: true,
      taperLeftDeg: 1,
      followBelow: true,
    });
    const aboveLobby = store.assignTaperGroupToZones('tg-b1', 'set-a', { includeLobby: false });
    assert.equal(aboveLobby.zoneMetrics[0].taperLeftDeg, 0, 'Lobby stays vertical when excluded');
    for (let zi = 1; zi < aboveLobby.zoneMetrics.length; zi++) {
      const zm = aboveLobby.zoneMetrics[zi];
      assert.equal(zm.taperLeftDeg, 1);
      assert.equal(zm.taperRightDeg, 1);
      if (zi > 1) {
        const prev = aboveLobby.zoneMetrics[zi - 1];
        assert.equal(zm.baseLeft, prev.topLeft, `Zone ${zi} baseLeft flush-joins below topLeft`);
        assert.equal(zm.baseRight, prev.topRight, `Zone ${zi} baseRight flush-joins below topRight`);
      }
    }

    // Adding floors to Zone 1 automatically reflows Zones 2..5 seamlessly
    const reflowed = store.updateZone('tg-b1', 'z1', { floors: 15 });
    for (let zi = 2; zi < reflowed.zoneMetrics.length; zi++) {
      assert.equal(reflowed.zoneMetrics[zi].baseLeft, reflowed.zoneMetrics[zi - 1].topLeft);
      assert.equal(reflowed.zoneMetrics[zi].baseRight, reflowed.zoneMetrics[zi - 1].topRight);
    }

    // Reassigning with includeLobby: true makes Lobby taper seamlessly too
    const withLobby = store.assignTaperGroupToZones('tg-b1', 'set-a', { includeLobby: true });
    assert.equal(withLobby.zoneMetrics[0].taperLeftDeg, 1);
    assert.equal(withLobby.zoneMetrics[1].baseLeft, withLobby.zoneMetrics[0].topLeft);
  });

  test('Taper Sets Fit-to-Top-Width mode, stacked Taper Sets, and store/XML round-trip', () => {
    const store = createBuildingStore([
      {
        id: 'tg-b2',
        name: 'Target Width & Dual Sets',
        x: 0,
        width: 80,
        taperGroups: [
          {
            id: 'set-fit',
            name: 'Fit 30m',
            mode: 'targetTopWidth',
            targetTopWidth: 30,
            followBelow: true,
          },
          {
            id: 'set-steep',
            name: 'Steep Crown',
            mode: 'angle',
            symmetric: true,
            taperLeftDeg: 4,
            followBelow: true,
          },
        ],
        zones: [
          { id: 'l1', kind: 'lobby', floors: 1, floorHeight: 8, width: 60 },
          { id: 'z1', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupId: 'set-fit' },
          { id: 'z2', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupId: 'set-fit' },
          { id: 'z3', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupId: 'set-fit' },
          { id: 'z4', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupId: 'set-fit' },
          { id: 'z5', kind: 'occupied', floors: 10, floorHeight: 4, width: 60, taperGroupId: 'set-fit' },
        ],
      },
    ]);

    const fitted = store.getById('tg-b2');
    const lastZm = fitted.zoneMetrics[fitted.zoneMetrics.length - 1];
    assert.ok(
      Math.abs(lastZm.topWidth - 30) <= 0.2,
      `expected topWidth ≈ 30m without manual calculation, got ${lastZm.topWidth}`
    );
    const solved = getTaperGroupResolvedAngle(fitted, 'set-fit');
    assert.ok(solved.leftDeg > 4 && solved.leftDeg < 5);

    // Assign upper 2 zones to a second stacked Taper Set with Follow Below
    store.updateZone('tg-b2', 'z4', { taperGroupId: 'set-steep', followBelow: true });
    store.updateZone('tg-b2', 'z5', { taperGroupId: 'set-steep' });
    const stacked = store.getById('tg-b2');
    assert.equal(stacked.zoneMetrics[4].taperLeftDeg, 4);
    assert.equal(stacked.zoneMetrics[4].baseLeft, stacked.zoneMetrics[3].topLeft);
    assert.equal(stacked.zoneMetrics[5].baseLeft, stacked.zoneMetrics[4].topLeft);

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
    assert.equal(afterRemove.zones[4].taperGroupId, null);
  });
});
