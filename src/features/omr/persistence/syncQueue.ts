import { getPendingSyncAttempts, markAttemptSynced } from "./attemptDb";
import { syncAttemptToCloud } from "./cloudSync";

export interface FlushSyncResult {
  synced: number;
  failed: number;
  remaining: number;
  error: string | null;
}

/**
 * Flush every pending snapshot for one owner. A failed item is retained in the
 * outbox, but does not prevent independent attempts from being backed up.
 */
export async function flushPendingSyncQueue(userId: string): Promise<FlushSyncResult> {
  const pending = await getPendingSyncAttempts(userId);
  let synced = 0;
  let failed = 0;
  let firstError: string | null = null;

  for (const attempt of pending) {
    try {
      await syncAttemptToCloud(attempt);
      await markAttemptSynced(attempt.id, attempt.updatedAt);
      synced += 1;
    } catch (error) {
      failed += 1;
      firstError ??= error instanceof Error ? error.message : "Cloud backup failed.";
    }
  }

  return {
    synced,
    failed,
    remaining: (await getPendingSyncAttempts(userId)).length,
    error: firstError,
  };
}
