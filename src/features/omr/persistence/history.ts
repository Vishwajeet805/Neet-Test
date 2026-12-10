import type { LocalAttempt } from "../types";
import { getAllAttempts } from "./attemptDb";
import { isCloudSyncConfigured, listCloudAttempts } from "./cloudSync";

export interface AttemptHistoryResult { attempts: LocalAttempt[]; cloudError: string | null }

export function mergeAttemptSnapshots(local: LocalAttempt[], cloud: LocalAttempt[]): LocalAttempt[] {
  const byId = new Map<string, LocalAttempt>();
  for (const attempt of [...local, ...cloud]) {
    if (!attempt?.id || !attempt.userId) continue;
    const previous = byId.get(attempt.id);
    if (!previous || attempt.updatedAt >= previous.updatedAt) byId.set(attempt.id, attempt);
  }

  // Sort explicitly by latest activity, never by the original creation date.
  // The ID tie-breaker makes equal timestamps deterministic across browsers/runtimes.
  return [...byId.values()].sort((left, right) => {
    const difference = Number(right.updatedAt) - Number(left.updatedAt);
    if (Number.isFinite(difference) && difference !== 0) return difference;
    return left.id.localeCompare(right.id);
  });
}

export async function loadAttemptHistory(userId: string): Promise<AttemptHistoryResult> {
  const local = await getAllAttempts(userId);
  if (!isCloudSyncConfigured()) return { attempts: local, cloudError: null };
  try {
    const rows = await listCloudAttempts(userId);
    const cloud = rows.map(row => row.payload as LocalAttempt)
      .filter(row => row?.userId === userId && typeof row.id === "string");
    return { attempts: mergeAttemptSnapshots(local, cloud), cloudError: null };
  } catch (error) {
    return { attempts: local, cloudError: error instanceof Error ? error.message : "Cloud history is unavailable." };
  }
}
