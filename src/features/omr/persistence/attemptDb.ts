import type { LocalAttempt } from "../types";
const DATABASE_NAME = "neet-practice-local";
const STORE_NAME = "attempts";
let databasePromise: Promise<IDBDatabase> | null = null;
let writeQueue: Promise<void> = Promise.resolve();
function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("This browser does not support IndexedDB."));
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("userId", "userId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { databasePromise = null; reject(request.error ?? new Error("Could not open local attempt storage.")); };
    request.onblocked = () => reject(new Error("Close other NEET Practice tabs to complete the local database upgrade."));
  });
  return databasePromise;
}
function writeAttempt(attempt: LocalAttempt): Promise<void> {
  return openDatabase().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(attempt);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local attempt save failed."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Local attempt save was interrupted."));
  }));
}
export function saveAttempt(attempt: LocalAttempt): Promise<void> {
  // Serial writes ensure an older snapshot cannot finish after and overwrite a newer one.
  writeQueue = writeQueue.catch(() => undefined).then(() => writeAttempt(attempt));
  return writeQueue;
}
export async function getLatestAttempt(userId: string): Promise<LocalAttempt | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).index("userId").getAll(IDBKeyRange.only(userId));
    request.onsuccess = () => {
      const attempts = request.result as LocalAttempt[];
      attempts.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(attempts[0] ?? null);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not restore the saved attempt."));
  });
}
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  return navigator.storage.persist();
}
