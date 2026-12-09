/* Photos in IndexedDB (database `pet-care`, store `photos`: { id, blob }). The name is prefixed with the tool
   because the origin (afonsobranco.github.io) is shared with the hub and the other tools. */
const DB_NAME = 'pet-care';
let dbp = null;

export function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) return reject(new Error('IndexedDB is not available'));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('photos')) req.result.createObjectStore('photos', { keyPath: 'id' }); };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); dbp = null; }; resolve(db); };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Pet Care is open in another tab with an older version'));
  });
  dbp.catch(() => { dbp = null; });
  return dbp;
}
const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Transaction aborted')); });
const result = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export async function get(id) { const db = await open(); return (await result(db.transaction('photos').objectStore('photos').get(id)))?.blob || null; }
export async function all() { const db = await open(); return result(db.transaction('photos').objectStore('photos').getAll()); }

/* put: [{ id, blob }], del: [ids]; replace clears the store first. One transaction. */
export async function write({ put = [], del = [], replace = false } = {}) {
  if (!put.length && !del.length && !replace) return;
  const db = await open();
  const tx = db.transaction('photos', 'readwrite');
  const s = tx.objectStore('photos');
  if (replace) s.clear();
  for (const id of del) s.delete(id);
  for (const p of put) s.put({ id: p.id, blob: p.blob });
  return done(tx);
}
