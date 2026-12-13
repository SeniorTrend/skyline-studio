// @ts-check
/** @import {HistoryAdapter, SerializedTimeline} from '../types/history.js' */
import { readIdentityFields, writeIdentityFields } from '../storage/identityFields.js';
// Semi-persistent per-savefile history storage backed by browser IndexedDB
// (with an injectable async adapter for deterministic Node unit/integration testing).

const DEFAULT_DB_NAME = 'skyline-studio:history:v1';
const STORE_NAME = 'timelines';

/** @returns {HistoryAdapter} */
function createIndexedDbAdapter(dbName = DEFAULT_DB_NAME) {
  /** @type {Promise<IDBDatabase | null> | null} */
  let dbPromise = null;

  function openDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(dbName, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return dbPromise;
  }

  /**
   * @template T
   * @param {IDBTransactionMode} mode
   * @param {(store: IDBObjectStore) => IDBRequest<T>} fn
   * @returns {Promise<T | null>}
   */
  async function runTx(mode, fn) {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  return {
    get: (key) => runTx('readonly', (store) => store.get(key)),
    set: (key, value) => runTx('readwrite', (store) => store.put(value, key)),
    delete: (key) => runTx('readwrite', (store) => store.delete(key)),
    clear: () => runTx('readwrite', (store) => store.clear()),
  };
}

/** @param {{dbName?: string, adapter?: HistoryAdapter | null}} [options] */
export function createHistoryStorage({ dbName = DEFAULT_DB_NAME, adapter = null } = {}) {
  const backing = adapter || createIndexedDbAdapter(dbName);

  return {
    /** @param {string} saveKey */
    async load(saveKey) {
      if (!saveKey) return null;
      return /** @type {SerializedTimeline | null} */ (readIdentityFields(await backing.get(String(saveKey))) ?? null);
    },
    /** @param {string} saveKey @param {SerializedTimeline} serializedTimeline */
    async save(saveKey, serializedTimeline) {
      if (!saveKey || !serializedTimeline) return;
      await backing.set(String(saveKey), writeIdentityFields(serializedTimeline));
    },
    /** @param {string} saveKey */
    async clearSave(saveKey) {
      if (!saveKey) return;
      await backing.delete(String(saveKey));
    },
    async clearAll() {
      await backing.clear();
    },
  };
}
