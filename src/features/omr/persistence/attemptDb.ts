import type { LocalAttempt } from "../types";

const DATABASE_NAME = "neet-practice-local";
const DATABASE_VERSION = 3;
const STORE_NAME = "attempts";
const PENDING_SYNC_STORE = "pending-sync";
const HISTORICAL_RESULTS_STORE = "historical-results";
let databasePromise: Promise<IDBDatabase> | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("This browser does not support IndexedDB."));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("userId", "userId", { unique: false });
      }
      if (!db.objectStoreNames.contains(HISTORICAL_RESULTS_STORE)) {
        const historical = db.createObjectStore(HISTORICAL_RESULTS_STORE, { keyPath: "resultId" });
        historical.createIndex("userId", "userId", { unique: false });
      }
      if (!db.objectStoreNames.contains(PENDING_SYNC_STORE)) {
        const pending = db.createObjectStore(PENDING_SYNC_STORE, { keyPath: "id" });
        pending.createIndex("userId", "userId", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        databasePromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      databasePromise = null;
      reject(request.error ?? new Error("Could not open local attempt storage."));
    };
    request.onblocked = () => {
      databasePromise = null;
      reject(new Error("Close other NEET Practice tabs to complete the local database upgrade."));
    };
  });
  return databasePromise;
}

/** Persist the attempt and its latest pending cloud snapshot atomically. */
function writeAttempt(attempt: LocalAttempt): Promise<void> {
  return openDatabase().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME, PENDING_SYNC_STORE], "readwrite");
    transaction.objectStore(STORE_NAME).put(attempt);
    transaction.objectStore(PENDING_SYNC_STORE).put(attempt);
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

export async function getAttemptById(userId: string, attemptId: string): Promise<LocalAttempt | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(attemptId);
    request.onsuccess = () => {
      const attempt = request.result as LocalAttempt | undefined;
      resolve(attempt?.userId === userId ? attempt : null);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not restore the selected local attempt."));
  });
}

export async function getLatestAttempt(userId: string): Promise<LocalAttempt | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly")
      .objectStore(STORE_NAME).index("userId").getAll(IDBKeyRange.only(userId));
    request.onsuccess = () => {
      const attempts = request.result as LocalAttempt[];
      attempts.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(attempts[0] ?? null);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not restore the saved attempt."));
  });
}

export async function getAllAttempts(userId: string): Promise<LocalAttempt[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly")
      .objectStore(STORE_NAME).index("userId").getAll(IDBKeyRange.only(userId));
    request.onsuccess = () => resolve((request.result as LocalAttempt[]).sort((a, b) => b.updatedAt - a.updatedAt));
    request.onerror = () => reject(request.error ?? new Error("Could not load local attempt history."));
  });
}

export async function getPendingSyncAttempts(userId: string): Promise<LocalAttempt[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(PENDING_SYNC_STORE, "readonly")
      .objectStore(PENDING_SYNC_STORE).index("userId").getAll(IDBKeyRange.only(userId));
    request.onsuccess = () => resolve((request.result as LocalAttempt[]).sort((a, b) => a.updatedAt - b.updatedAt));
    request.onerror = () => reject(request.error ?? new Error("Could not load pending cloud backups."));
  });
}

/** Remove only the exact snapshot version acknowledged by the cloud. */
export async function markAttemptSynced(attemptId: string, syncedUpdatedAt: number): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(PENDING_SYNC_STORE, "readwrite");
    const store = transaction.objectStore(PENDING_SYNC_STORE);
    const request = store.get(attemptId);
    request.onsuccess = () => {
      const current = request.result as LocalAttempt | undefined;
      if (current && current.updatedAt === syncedUpdatedAt) store.delete(attemptId);
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not acknowledge the cloud backup."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Cloud backup acknowledgement was interrupted."));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  return navigator.storage.persist();
}


/** Save historical result JSON locally before attempting any cloud backup. */
export async function saveHistoricalResultLocal(result: {
  resultId: string; userId: string; importedAt: number; syncStatus: "pending" | "synced";
  [key: string]: unknown;
}): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(HISTORICAL_RESULTS_STORE, "readwrite");
    transaction.objectStore(HISTORICAL_RESULTS_STORE).put(result);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save the historical result locally."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Historical result local save was interrupted."));
  });
}

export async function getAllHistoricalResults(userId: string): Promise<Array<Record<string, unknown>>> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(HISTORICAL_RESULTS_STORE, "readonly")
      .objectStore(HISTORICAL_RESULTS_STORE).index("userId").getAll(IDBKeyRange.only(userId));
    request.onsuccess = () => resolve((request.result as Array<Record<string, unknown>>)
      .sort((a, b) => Number(b.importedAt) - Number(a.importedAt)));
    request.onerror = () => reject(request.error ?? new Error("Could not load local historical results."));
  });
}

export async function deleteHistoricalResultLocal(userId: string, resultId: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(HISTORICAL_RESULTS_STORE, "readwrite");
    const store = transaction.objectStore(HISTORICAL_RESULTS_STORE);
    const request = store.get(resultId);
    request.onsuccess = () => {
      if (request.result?.userId === userId) store.delete(resultId);
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not delete the local historical result."));
  });
}
