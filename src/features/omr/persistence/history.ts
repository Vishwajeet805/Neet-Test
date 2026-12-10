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
  return [...byId.values()].sort((a,b) => b.updatedAt-a.updatedAt);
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
