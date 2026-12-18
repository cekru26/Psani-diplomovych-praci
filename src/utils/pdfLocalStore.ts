const DB_NAME = 'thesisai_pdf_cache';
const STORE_NAME = 'pdfs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalPdf(sourceKey: string, file: File): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(file, sourceKey);
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    // Fallback silently if IndexedDB unavailable
  }
}

export async function getLocalPdfUrl(sourceKey: string): Promise<string | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(sourceKey);
    const file = await new Promise<Blob | undefined>((res, rej) => {
      req.onsuccess = () => res(req.result as Blob | undefined);
      req.onerror = () => rej(req.error);
    });
    if (!file) return null;
    return URL.createObjectURL(file);
  } catch {
    return null;
  }
}
