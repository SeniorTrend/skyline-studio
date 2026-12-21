// @ts-check
/** @import * as History from '../types/history.js' */
// Pure, modular DAG-ready timeline / Undo-Redo engine.
// Stores immutable HistoryNodes in a Map<key, node> with reversible per-building deltas,
// transaction coalescing, LCA jumpTo, checkpoint compaction, and JSON serialization.

import { serializeBuildingForSave } from '../storage/buildingSections.js';

/** @param {History.Snapshot} buildings */
function cloneBuildingList(buildings) {
  return (Array.isArray(buildings) ? buildings : []).map((b) => serializeBuildingForSave(b));
}

/**
 * @param {History.Snapshot} prevList
 * @param {History.Snapshot} nextList
 */
function diffBuildingLists(prevList, nextList) {
  const prevByKey = new Map(prevList.map((b) => [b.key, b]));
  const nextByKey = new Map(nextList.map((b) => [b.key, b]));

  const added = [];
  const removed = [];
  const updated = [];

  for (const [key, nextB] of nextByKey.entries()) {
    const prevB = prevByKey.get(key);
    if (!prevB) {
      added.push(nextB);
    } else if (JSON.stringify(prevB) !== JSON.stringify(nextB)) {
      updated.push({ key, before: prevB, after: nextB });
    }
  }
  for (const [key, prevB] of prevByKey.entries()) {
    if (!nextByKey.has(key)) {
      removed.push(prevB);
    }
  }

  return {
    added,
    removed,
    updated,
    prevOrder: prevList.map((b) => b.key),
    nextOrder: nextList.map((b) => b.key),
  };
}

/** @param {History.Delta} delta */
function isEmptyDelta(delta) {
  return (
    delta.added.length === 0 &&
    delta.removed.length === 0 &&
    delta.updated.length === 0 &&
    delta.prevOrder.join(',') === delta.nextOrder.join(',')
  );
}

/**
 * @param {History.Snapshot} buildings
 * @param {History.Delta} delta
 */
function applyDeltaForward(buildings, delta) {
  const map = new Map(buildings.map((b) => [b.key, b]));
  for (const r of delta.removed) map.delete(r.key);
  for (const u of delta.updated) map.set(u.key, u.after);
  for (const a of delta.added) map.set(a.key, a);
  return delta.nextOrder.map((key) => map.get(key)).filter(building => building !== undefined);
}

/**
 * @param {History.Snapshot} buildings
 * @param {History.Delta} delta
 */
function applyDeltaBackward(buildings, delta) {
  const map = new Map(buildings.map((b) => [b.key, b]));
  for (const a of delta.added) map.delete(a.key);
  for (const u of delta.updated) map.set(u.key, u.before);
  for (const r of delta.removed) map.set(r.key, r);
  return delta.prevOrder.map((key) => map.get(key)).filter(building => building !== undefined);
}

/** @param {{ initialBuildings?: History.Snapshot, maxNodes?: number }} [options] */
export function createTimeline({
  initialBuildings = [],
  maxNodes = 200,
} = {}) {
  /** @type {Map<string, History.Revision>} */
  const nodes = new Map();
  let nextSeq = 1;
  let rootKey = '';
  let headKey = '';
  let currentBuildings = cloneBuildingList(initialBuildings);
  /** @type {History.Transaction | null} */
  let activeTransaction = null;

  /** @param {string} key */
  function requireNode(key) {
    const node = nodes.get(key);
    if (!node) throw new Error('Missing timeline node ' + key);
    return node;
  }

  function makeKey() {
    return `hist-${nextSeq++}`;
  }

  /** @param {History.Snapshot} buildings */
  function initRoot(buildings, label = 'Initial State') {
    nodes.clear();
    nextSeq = 1;
    currentBuildings = cloneBuildingList(buildings);
    const key = makeKey();
    /** @type {History.Revision} */
    const rootNode = {
      key,
      parentKey: null,
      childKeys: [],
      label,
      timestamp: Date.now(),
      meta: {},
      snapshot: currentBuildings,
      delta: null,
    };
    nodes.set(key, rootNode);
    rootKey = key;
    headKey = key;
    activeTransaction = null;
    return rootNode;
  }

  initRoot(initialBuildings);

  /**
   * @param {string} label
   * @param {History.Snapshot} nextBuildings
   * @param {History.Metadata} [meta]
   */
  function record(label, nextBuildings, meta = {}) {
    const clonedNext = cloneBuildingList(nextBuildings);
    if (activeTransaction) {
      activeTransaction.latestBuildings = clonedNext;
      activeTransaction.latestMeta = { ...activeTransaction.latestMeta, ...meta };
      currentBuildings = clonedNext;
      return nodes.get(headKey);
    }

    const delta = diffBuildingLists(currentBuildings, clonedNext);
    if (isEmptyDelta(delta)) {
      return nodes.get(headKey);
    }

    const parent = requireNode(headKey);
    const key = makeKey();
    /** @type {History.Revision} */
    const node = {
      key,
      parentKey: headKey,
      childKeys: [],
      label: String(label || 'Edit'),
      timestamp: Date.now(),
      meta: { ...meta },
      snapshot: null,
      delta,
    };
    nodes.set(key, node);
    if (parent) {
      parent.childKeys = [...parent.childKeys, key];
    }
    headKey = key;
    currentBuildings = clonedNext;

    if (nodes.size > maxNodes) {
      compact(Math.max(20, Math.floor(maxNodes * 0.75)));
    }
    return node;
  }

  function beginTransaction(label = 'Edit') {
    if (activeTransaction) return;
    activeTransaction = {
      label: String(label || 'Edit'),
      startBuildings: currentBuildings,
      latestBuildings: currentBuildings,
      latestMeta: {},
    };
  }

  /**
   * @param {History.Snapshot | null} [finalBuildings]
   * @param {History.Metadata} [meta]
   */
  function commitTransaction(finalBuildings = null, meta = {}) {
    if (!activeTransaction) return null;
    const tx = activeTransaction;
    activeTransaction = null;
    const target = finalBuildings ? cloneBuildingList(finalBuildings) : tx.latestBuildings;
    currentBuildings = tx.startBuildings;
    return record(tx.label, target, { ...tx.latestMeta, ...meta });
  }

  function cancelTransaction() {
    if (!activeTransaction) return;
    currentBuildings = activeTransaction.startBuildings;
    activeTransaction = null;
  }

  /** @param {string} nodeKey */
  function pathToRoot(nodeKey) {
    const path = [];
    /** @type {string | null} */
    let cur = nodeKey;
    while (cur && nodes.has(cur)) {
      path.push(cur);
      cur = requireNode(cur).parentKey;
    }
    return path;
  }

  /** @param {string} targetKey */
  function jumpTo(targetKey) {
    if (!targetKey || !nodes.has(targetKey)) return null;
    if (activeTransaction) cancelTransaction();
    if (targetKey === headKey) {
      return { node: nodes.get(headKey), buildings: cloneBuildingList(currentBuildings) };
    }

    const fromPath = pathToRoot(headKey);
    const toPath = pathToRoot(targetKey);
    const toSet = new Set(toPath);
    const lcaKey = fromPath.find((key) => toSet.has(key));
    if (!lcaKey) return null;

    let state = currentBuildings;
    // Walk up from headKey to lcaKey applying inverse deltas
    /** @type {string | null} */
    let cur = headKey;
    while (cur && cur !== lcaKey) {
      const node = requireNode(cur);
      if (node.delta) {
        state = applyDeltaBackward(state, node.delta);
      }
      cur = node.parentKey;
    }

    // Collect path from lcaKey down to targetKey
    const down = [];
    cur = targetKey;
    while (cur && cur !== lcaKey) {
      down.push(cur);
      cur = requireNode(cur).parentKey;
    }
    down.reverse();

    for (const key of down) {
      const node = requireNode(key);
      if (node.snapshot) {
        state = cloneBuildingList(node.snapshot);
      } else if (node.delta) {
        state = applyDeltaForward(state, node.delta);
      }
    }

    headKey = targetKey;
    currentBuildings = state;
    return { node: nodes.get(headKey), buildings: cloneBuildingList(currentBuildings) };
  }

  function undo() {
    const head = nodes.get(headKey);
    if (!head || !head.parentKey) return null;
    return jumpTo(head.parentKey);
  }

  function redo() {
    const head = nodes.get(headKey);
    if (!head || head.childKeys.length === 0) return null;
    const nextKey = head.childKeys[head.childKeys.length - 1];
    return jumpTo(nextKey);
  }

  function canUndo() {
    const head = nodes.get(headKey);
    return Boolean(head && head.parentKey);
  }

  function canRedo() {
    const head = nodes.get(headKey);
    return Boolean(head && head.childKeys.length > 0);
  }

  function getEntries() {
    // Active linear chain from root to deepest active redo leaf
    const ancestors = pathToRoot(headKey).reverse();
    const chain = [...ancestors];
    let cur = nodes.get(headKey);
    while (cur && cur.childKeys.length > 0) {
      const nextKey = cur.childKeys[cur.childKeys.length - 1];
      chain.push(nextKey);
      cur = nodes.get(nextKey);
    }
    return chain.map((key) => {
      const n = requireNode(key);
      return {
        key: n.key,
        parentKey: n.parentKey,
        label: n.label,
        timestamp: n.timestamp,
        isCurrent: n.key === headKey,
        branchCount: n.childKeys.length,
      };
    });
  }

  function compact(keepLast = 50) {
    const chain = pathToRoot(headKey).reverse();
    if (chain.length <= keepLast + 1) return;

    const newRootIndex = chain.length - keepLast - 1;
    const newRootKey = chain[newRootIndex];

    // Reconstruct state at newRootKey
    const savedHead = headKey;
    const savedBuildings = currentBuildings;
    const atNewRoot = jumpTo(newRootKey);
    const rootSnapshot = atNewRoot ? atNewRoot.buildings : cloneBuildingList(savedBuildings);

    // Restore head
    headKey = savedHead;
    currentBuildings = savedBuildings;

    // Collect all descendants of newRootKey to keep
    const keepKeys = new Set();
    const stack = [newRootKey];
    while (stack.length > 0) {
      const key = stack.pop();
      if (!key || !nodes.has(key) || keepKeys.has(key)) continue;
      keepKeys.add(key);
      const n = requireNode(key);
      for (const c of n.childKeys) stack.push(c);
    }

    for (const key of Array.from(nodes.keys())) {
      if (!keepKeys.has(key)) nodes.delete(key);
    }

    const newRoot = requireNode(newRootKey);
    newRoot.parentKey = null;
    newRoot.delta = null;
    newRoot.snapshot = rootSnapshot;
    rootKey = newRootKey;
  }

  function serialize() {
    return {
      version: 1,
      nextSeq,
      rootKey,
      headKey,
      nodes: Array.from(nodes.values()),
    };
  }

  /** @param {History.SerializedTimeline} serialized */
  function hydrate(serialized) {
    if (!serialized || !Array.isArray(serialized.nodes) || serialized.nodes.length === 0) {
      return false;
    }
    nodes.clear();
    for (const n of serialized.nodes) {
      nodes.set(n.key, {
        ...n,
        childKeys: Array.isArray(n.childKeys) ? [...n.childKeys] : [],
      });
    }
    rootKey = serialized.rootKey;
    headKey = rootKey;
    nextSeq = Number(serialized.nextSeq) || nodes.size + 1;
    const root = nodes.get(rootKey);
    if (!root || !Array.isArray(root.snapshot)) {
      initRoot([]);
      return false;
    }
    currentBuildings = cloneBuildingList(root.snapshot);
    activeTransaction = null;
    if (serialized.headKey && nodes.has(serialized.headKey)) {
      jumpTo(serialized.headKey);
    }
    return true;
  }

  return {
    record,
    beginTransaction,
    commitTransaction,
    cancelTransaction,
    undo,
    redo,
    jumpTo,
    canUndo,
    canRedo,
    getEntries,
    getHeadKey: () => headKey,
    getCurrentBuildings: () => cloneBuildingList(currentBuildings),
    compact,
    reset: initRoot,
    serialize,
    hydrate,
  };
}
