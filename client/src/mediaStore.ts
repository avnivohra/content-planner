// Original photos and videos are too big for localStorage,
// so they're kept in the browser's IndexedDB, keyed by post id.

const DB_NAME = "cue-media";
const STORE = "files";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = action(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveMedia(id: string, file: File) {
  try {
    await run("readwrite", (store) => store.put(file, id));
  } catch {
    console.warn("Could not save the original file (storage may be full)");
  }
}

export async function loadMedia(id: string): Promise<File | null> {
  try {
    return (await run<File | undefined>("readonly", (store) => store.get(id))) ?? null;
  } catch {
    return null;
  }
}

export async function deleteMedia(id: string) {
  try {
    await run("readwrite", (store) => store.delete(id));
  } catch {
    // nothing to clean up
  }
}
