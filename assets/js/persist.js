/* =====================================================================
   persist.js — automatic local persistence:
   • project structure (EDL/titles/effects) in localStorage
   • media files (blobs) in IndexedDB, to rebuild them after a refresh
   No dependency on other modules (avoids circular imports).
   ===================================================================== */

const LS_KEY = 'rc-autosave-v1';
const DB_NAME = 'roticut';
const STORE = 'media';
const DB_VER = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    let r;
    try { r = indexedDB.open(DB_NAME, DB_VER); }
    catch (e) { return reject(e); }
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/* ---------- media blobs (IndexedDB) ---------- */
export async function putBlob(id, file) {
  try {
    const db = await openDB();
    return await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(file, id);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    });
  } catch (_) { return false; }
}

export async function getBlob(id) {
  try {
    const db = await openDB();
    return await new Promise((res) => {
      const tx = db.transaction(STORE, 'readonly');
      const rq = tx.objectStore(STORE).get(id);
      rq.onsuccess = () => res(rq.result || null);
      rq.onerror = () => res(null);
    });
  } catch (_) { return null; }
}

export async function deleteBlob(id) {
  try {
    const db = await openDB();
    return await new Promise((res) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
    });
  } catch (_) { return false; }
}

export async function clearBlobs() {
  try {
    const db = await openDB();
    return await new Promise((res) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
    });
  } catch (_) { return false; }
}

/* ---------- project structure (localStorage) ---------- */
export function saveProjectLocal(projectJson) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(projectJson)); return true; }
  catch (_) { return false; }   // quota exceeded: ignored
}

export function loadProjectLocal() {
  try { const s = localStorage.getItem(LS_KEY); return s ? JSON.parse(s) : null; }
  catch (_) { return null; }
}

export function clearProjectLocal() {
  try { localStorage.removeItem(LS_KEY); } catch (_) {}
}
