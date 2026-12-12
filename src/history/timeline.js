// Pure, modular DAG-ready timeline / Undo-Redo engine.
// Stores immutable HistoryNodes in a Map<id, node> with reversible per-building deltas,
// transaction coalescing, LCA jumpTo, checkpoint compaction, and JSON serialization.

import { serializeBuildingForSave } from '../storage.js';

function cloneBuildingList(buildings) {
  return (Array.isArray(buildings) ? buildings : []).map((b) => serializeBuildingForSave(b));
}

function diffBuildingLists(prevList, nextList) {
  const prevById = new Map(prevList.map((b) => [b.id, b]));
  const nextById = new Map(nextList.map((b) => [b.id, b]));

  const added = [];
  const removed = [];
  const updated = [];

  for (const [id, nextB] of nextById.entries()) {
    const prevB = prevById.get(id);
    if (!prevB) {
      added.push(nextB);
    } else if (JSON.stringify(prevB) !== JSON.stringify(nextB)) {
      updated.push({ id, before: prevB, after: nextB });
    }
  }
  for (const [id, prevB] of prevById.entries()) {
    if (!nextById.has(id)) {
      removed.push(prevB);
    }
  }

  return {
    added,
    removed,
    updated,
    prevOrder: prevList.map((b) => b.id),
    nextOrder: nextList.map((b) => b.id),
  };
}

function isEmptyDelta(delta) {
  return (
    delta.added.length === 0 &&
    delta.removed.length === 0 &&
    delta.updated.length === 0 &&
    delta.prevOrder.join(',') === delta.nextOrder.join(',')
  );
}

function applyDeltaForward(buildings, delta) {
  const map = new Map(buildings.map((b) => [b.id, b]));
  for (const r of delta.removed) map.delete(r.id);
  for (const u of delta.updated) map.set(u.id, u.after);
  for (const a of delta.added) map.set(a.id, a);
  return delta.nextOrder.map((id) => map.get(id)).filter(Boolean);
}

function applyDeltaBackward(buildings, delta) {
  const map = new Map(buildings.map((b) => [b.id, b]));
  for (const a of delta.added) map.delete(a.id);
  for (const u of delta.updated) map.set(u.id, u.before);
  for (const r of delta.removed) map.set(r.id, r);
  return delta.prevOrder.map((id) => map.get(id)).filter(Boolean);
}

export function createTimeline({
  initialBuildings = [],
  maxNodes = 200,
} = {}) {
  const nodes = new Map();
  let nextSeq = 1;
  let rootId = null;
  let headId = null;
  let currentBuildings = cloneBuildingList(initialBuildings);
  let activeTransaction = null;

  function makeId() {
    return `hist-${nextSeq++}`;
  }

  function initRoot(buildings, label = 'Initial State') {
    nodes.clear();
    nextSeq = 1;
    currentBuildings = cloneBuildingList(buildings);
    const id = makeId();
    const rootNode = {
      id,
      parentId: null,
      childIds: [],
      label,
      timestamp: Date.now(),
      meta: {},
      snapshot: currentBuildings,
      delta: null,
    };
    nodes.set(id, rootNode);
    rootId = id;
    headId = id;
    activeTransaction = null;
    return rootNode;
  }

  initRoot(initialBuildings);

  function record(label, nextBuildings, meta = {}) {
    const clonedNext = cloneBuildingList(nextBuildings);
    if (activeTransaction) {
      activeTransaction.latestBuildings = clonedNext;
      activeTransaction.latestMeta = { ...activeTransaction.latestMeta, ...meta };
      currentBuildings = clonedNext;
      return nodes.get(headId);
    }

    const delta = diffBuildingLists(currentBuildings, clonedNext);
    if (isEmptyDelta(delta)) {
      return nodes.get(headId);
    }

    const parent = nodes.get(headId);
    const id = makeId();
    const node = {
      id,
      parentId: headId,
      childIds: [],
      label: String(label || 'Edit'),
      timestamp: Date.now(),
      meta: { ...meta },
      snapshot: null,
      delta,
    };
    nodes.set(id, node);
    if (parent) {
      parent.childIds = [...parent.childIds, id];
    }
    headId = id;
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

  function pathToRoot(nodeId) {
    const path = [];
    let cur = nodeId;
    while (cur && nodes.has(cur)) {
      path.push(cur);
      cur = nodes.get(cur).parentId;
    }
    return path;
  }

  function jumpTo(targetId) {
    if (!targetId || !nodes.has(targetId)) return null;
    if (activeTransaction) cancelTransaction();
    if (targetId === headId) {
      return { node: nodes.get(headId), buildings: cloneBuildingList(currentBuildings) };
    }

    const fromPath = pathToRoot(headId);
    const toPath = pathToRoot(targetId);
    const toSet = new Set(toPath);
    const lcaId = fromPath.find((id) => toSet.has(id));
    if (!lcaId) return null;

    let state = currentBuildings;
    // Walk up from headId to lcaId applying inverse deltas
    let cur = headId;
    while (cur && cur !== lcaId) {
      const node = nodes.get(cur);
      if (node.delta) {
        state = applyDeltaBackward(state, node.delta);
      }
      cur = node.parentId;
    }

    // Collect path from lcaId down to targetId
    const down = [];
    cur = targetId;
    while (cur && cur !== lcaId) {
      down.push(cur);
      cur = nodes.get(cur).parentId;
    }
    down.reverse();

    for (const id of down) {
      const node = nodes.get(id);
      if (node.snapshot) {
        state = cloneBuildingList(node.snapshot);
      } else if (node.delta) {
        state = applyDeltaForward(state, node.delta);
      }
    }

    headId = targetId;
    currentBuildings = state;
    return { node: nodes.get(headId), buildings: cloneBuildingList(currentBuildings) };
  }

  function undo() {
    const head = nodes.get(headId);
    if (!head || !head.parentId) return null;
    return jumpTo(head.parentId);
  }

  function redo() {
    const head = nodes.get(headId);
    if (!head || head.childIds.length === 0) return null;
    const nextId = head.childIds[head.childIds.length - 1];
    return jumpTo(nextId);
  }

  function canUndo() {
    const head = nodes.get(headId);
    return Boolean(head && head.parentId);
  }

  function canRedo() {
    const head = nodes.get(headId);
    return Boolean(head && head.childIds.length > 0);
  }

  function getEntries() {
    // Active linear chain from root to deepest active redo leaf
    const ancestors = pathToRoot(headId).reverse();
    const chain = [...ancestors];
    let cur = nodes.get(headId);
    while (cur && cur.childIds.length > 0) {
      const nextId = cur.childIds[cur.childIds.length - 1];
      chain.push(nextId);
      cur = nodes.get(nextId);
    }
    return chain.map((id) => {
      const n = nodes.get(id);
      return {
        id: n.id,
        parentId: n.parentId,
        label: n.label,
        timestamp: n.timestamp,
        isCurrent: n.id === headId,
        branchCount: n.childIds.length,
      };
    });
  }

  function compact(keepLast = 50) {
    const chain = pathToRoot(headId).reverse();
    if (chain.length <= keepLast + 1) return;

    const newRootIndex = chain.length - keepLast - 1;
    const newRootId = chain[newRootIndex];

    // Reconstruct state at newRootId
    const savedHead = headId;
    const savedBuildings = currentBuildings;
    const atNewRoot = jumpTo(newRootId);
    const rootSnapshot = atNewRoot ? atNewRoot.buildings : cloneBuildingList(savedBuildings);

    // Restore head
    headId = savedHead;
    currentBuildings = savedBuildings;

    // Collect all descendants of newRootId to keep
    const keepIds = new Set();
    const stack = [newRootId];
    while (stack.length > 0) {
      const id = stack.pop();
      if (!nodes.has(id) || keepIds.has(id)) continue;
      keepIds.add(id);
      const n = nodes.get(id);
      for (const c of n.childIds) stack.push(c);
    }

    for (const id of Array.from(nodes.keys())) {
      if (!keepIds.has(id)) nodes.delete(id);
    }

    const newRoot = nodes.get(newRootId);
    newRoot.parentId = null;
    newRoot.delta = null;
    newRoot.snapshot = rootSnapshot;
    rootId = newRootId;
  }

  function serialize() {
    return {
      version: 1,
      nextSeq,
      rootId,
      headId,
      nodes: Array.from(nodes.values()),
    };
  }

  function hydrate(serialized) {
    if (!serialized || !Array.isArray(serialized.nodes) || serialized.nodes.length === 0) {
      return false;
    }
    nodes.clear();
    for (const n of serialized.nodes) {
      nodes.set(n.id, {
        ...n,
        childIds: Array.isArray(n.childIds) ? [...n.childIds] : [],
      });
    }
    rootId = serialized.rootId;
    headId = rootId;
    nextSeq = Number(serialized.nextSeq) || nodes.size + 1;
    const root = nodes.get(rootId);
    if (!root || !Array.isArray(root.snapshot)) {
      initRoot([]);
      return false;
    }
    currentBuildings = cloneBuildingList(root.snapshot);
    activeTransaction = null;
    if (serialized.headId && nodes.has(serialized.headId)) {
      jumpTo(serialized.headId);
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
    getHeadId: () => headId,
    getCurrentBuildings: () => cloneBuildingList(currentBuildings),
    compact,
    reset: initRoot,
    serialize,
    hydrate,
  };
}
