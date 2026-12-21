import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, matchesGlob } from 'node:path';
import { pathToFileURL } from 'node:url';
import { nodeFacade } from '../scripts/browserModules.mjs';
import { packageSite } from '../scripts/build.mjs';
import { readModuleGraph } from './helpers/moduleGraph.js';
import { domainModules } from './helpers/domainModules.js';

function walk(edges, roots, check = () => {}) {
  const complete = new Set();
  function visit(file, route) {
    if (complete.has(file)) return;
    const path = [...route, file];
    assert.ok(!route.includes(file), 'Circular dependency: ' + path.join(' → '));
    check(file, path.join(' → '));
    assert.ok(Object.hasOwn(edges, file), 'Unresolved module: ' + path.join(' → '));
    for (const dependency of edges[file]) visit(dependency, path);
    complete.add(file);
  }
  for (const root of roots) visit(root, []);
}

describe('Application architecture', () => {
  const graph = readModuleGraph();
  const files = Object.keys(graph);
  test('static imports and re-exports are acyclic', () => {
    assert.ok(files.includes('src/app.js'));
    walk(graph, files);
  });

  test('each runtime TypeScript module has one matching Node facade and no duplicate logic', async () => {
    for (const file of files.filter(name => name.endsWith('.ts') && !name.startsWith('src/types/'))) {
      const facade = file.replace(/\.ts$/, '.js');
      assert.equal((await readFile(facade, 'utf8')).trim(), nodeFacade(facade), facade);
    }
  });

  test('the shipped browser graph is JavaScript only and matches Node for generation and camera math', async t => {
    const output = await mkdtemp(join(tmpdir(), 'skyline-site-'));
    t.after(() => rm(output, { recursive: true, force: true }));
    await packageSite(output);
    const browser = readModuleGraph(output);
    assert.deepEqual(Object.keys(browser).sort(), files.filter(file => file.endsWith('.js')).sort());
    for (const page of ['index.html', 'ribbon.html']) {
      assert.match(await readFile(join(output, page), 'utf8'), /src="\.\/src\/app\.js"/);
    }
    walk(browser, Object.keys(browser), (file, path) => {
      assert.match(file, /\.js$/, path);
      assert.ok(!file.startsWith('src/types/'), path);
    });
    const load = file => import(pathToFileURL(join(output, 'src', file)).href);
    const model = await load('model.js');
    const camera = await load('camera.js');
    const source = await import('../src/model.js');
    const view = await import('../src/camera.js');
    for (const distribution of source.HEIGHT_DISTRIBUTIONS) {
      const options = { seed: '123456789', count: 4, distribution };
      assert.deepEqual(model.generateRandomSkyline(options), source.generateRandomSkyline(options));
    }
    const presets = await load('presets.js');
    const localPresets = await import('../src/presets.js');
    assert.deepEqual(presets.createDefaultSkyline(), localPresets.createDefaultSkyline());
    const zoom = api => api.zoomAtScreenPoint(api.createCamera(720, 480), 1.5, 240, 80);
    assert.deepEqual(zoom(camera), zoom(view));
    const { createZoneSession } = await load('app/zoneSession.js');
    const { describeFloor } = await load('building/floorQuery.js');
    const session = createZoneSession([{ key: 'tower', zones: [{ kind: 'lobby' }] }]);
    assert.ok(session.addZone({ buildingKey: 'tower', kind: 'occupied', floors: 62 }).ok);
    assert.equal(describeFloor(session.getBuildings()[0], 63).zoneKind, 'occupied');
    assert.ok(session.undo());
    assert.equal(session.getBuildings()[0].floors.length, 1);
  });

  test('building features do not reach storage, editing commands or the mutable store', () => {
    const features = files.filter(file => file.startsWith('src/building/'));
    assert.ok(features.includes('src/building/structure.js'));
    walk(graph, features, (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:storage[./]|app\/|history\/|buildingStore\.[jt]s$)/, path);
    });
  });

  test('editor tabs cannot mount each other or access persistence', () => {
    const tabs = files.filter(file => /^src\/ui\/editor\/.*Tab\.js$/.test(file));
    assert.ok(tabs.includes('src/ui/editor/generalTab.js'));
    for (const tab of tabs) {
      walk(graph, [tab], (file, path) => {
        assert.ok(file === tab || !tabs.includes(file), path);
        assert.doesNotMatch(file, /^src\/(?:storage[./]|history\/|uiPrefs\.[jt]s$)/, path);
      });
    }
  });

  test('read-only viewing is independent of editing and browser persistence', () => {
    walk(graph, ['src/render/scene.js', 'src/interaction/cameraNavigation.js', 'src/storage/document.js'], (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:ui\/|history\/|app\/|render\/(?:handles|overlays)\.[jt]s|(?:app|buildingStore|interaction|renderer|storage|uiPrefs)\.[jt]s$)/, path);
    });
  });

  test('document reading, floor queries and generation need no camera, mutable store, commands or history', () => {
    const sources = ['src/storage/document.js', 'src/building/floorQuery.js', 'src/skylineGenerator.js', 'src/presets.js'];
    walk(graph, sources, (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:app\/|history\/|interaction\/|(?:buildingStore|camera|interaction|storage|uiPrefs)\.[jt]s$)/, path);
    });
  });

  test('zone commands can run alone and the in-memory session adds only portable history', () => {
    walk(graph, ['src/app/zoneCommands.js'], (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:history\/|storage[./]|uiPrefs\.)/, path);
    });
    walk(graph, ['src/app/zoneSession.js'], (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:history\/historyStorage|app\/(?:workspaceSession|editor|autosave)|(?:camera|storage|uiPrefs)\.[jt]s$)/, path);
    });
  });

  test('domain modules cannot reach UI or rendering code, even through a facade', () => {
    const roots = files.filter(file => domainModules.some(pattern => matchesGlob(file, pattern)));
    assert.ok(roots.includes('src/app/skylineCommands.js'));
    assert.ok(roots.includes('src/history/timeline.js'));
    walk(graph, roots, (file, path) => {
      assert.doesNotMatch(file, /^src\/(?:ui\/|render\/|renderer\.[jt]s$|app\.[jt]s$)/, path);
    });
  });
});
