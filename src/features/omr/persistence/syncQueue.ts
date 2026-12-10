import { getPendingSyncAttempts, markAttemptSynced } from "./attemptDb";
import { syncAttemptToCloud } from "./cloudSync";

export async function flushPendingSyncQueue(userId: string): Promise<{ synced: number; remaining: number; error: string | null }> {
  const pending = await getPendingSyncAttempts(userId);
  let synced = 0;
  for (const attempt of pending) {
    try {
      await syncAttemptToCloud(attempt);
      await markAttemptSynced(attempt.id, attempt.updatedAt);
      synced += 1;
    } catch (error) {
      return {
        synced,
        remaining: (await getPendingSyncAttempts(userId)).length,
        error: error instanceof Error ? error.message : "Cloud backup failed.",
      };
    }
  }
  return { synced, remaining: (await getPendingSyncAttempts(userId)).length, error: null };
}
