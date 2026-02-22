const DB_NAME = "space-intelligence-cache";
const DB_VERSION = 1;
const STORE_NAME = "responses";
const TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ENTRIES = 50;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCached(key) {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const entry = req.result;
        if (!entry) return resolve(null);
        resolve({
          data: entry.data,
          fresh: Date.now() - entry.timestamp < TTL_MS,
          age: Date.now() - entry.timestamp,
        });
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function setCache(key, data) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put({ data, timestamp: Date.now() }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Evict oldest entries if over limit
    await _evictOldEntries(db);
  } catch (err) {
    if (err?.name === "QuotaExceededError") {
      try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        await new Promise((r) => { tx.oncomplete = r; tx.onerror = r; });
        // Retry the write after clearing
        const tx2 = db.transaction(STORE_NAME, "readwrite");
        tx2.objectStore(STORE_NAME).put({ data, timestamp: Date.now() }, key);
        await new Promise((r) => { tx2.oncomplete = r; tx2.onerror = r; });
      } catch {
        // Give up silently — cache is non-critical
      }
    }
  }
}

async function _evictOldEntries(db) {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);

    // Collect all entries with their timestamps
    const entries = [];
    const cursorReq = store.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        entries.push({ key: cursor.key, timestamp: cursor.value?.timestamp || 0 });
        cursor.continue();
      } else {
        // All entries collected — evict if over limit
        if (entries.length > MAX_ENTRIES) {
          entries.sort((a, b) => a.timestamp - b.timestamp);
          const toDelete = entries.length - MAX_ENTRIES;
          for (let i = 0; i < toDelete; i++) {
            store.delete(entries[i].key);
          }
        }
      }
    };
    cursorReq.onerror = () => resolve();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
