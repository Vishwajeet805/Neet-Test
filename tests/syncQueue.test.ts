import { beforeEach, describe, expect, it, vi } from "vitest";

const getPendingSyncAttempts = vi.fn();
const markAttemptSynced = vi.fn();
const syncAttemptToCloud = vi.fn();

vi.mock("../src/features/omr/persistence/attemptDb", () => ({
  getPendingSyncAttempts,
  markAttemptSynced,
}));
vi.mock("../src/features/omr/persistence/cloudSync", () => ({
  syncAttemptToCloud,
}));

import { flushPendingSyncQueue } from "../src/features/omr/persistence/syncQueue";

const attempt = (id: string) => ({ id, updatedAt: 123, userId: "student-a" });

describe("pending cloud backup queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPendingSyncAttempts.mockResolvedValue([attempt("a"), attempt("b"), attempt("c")]);
    markAttemptSynced.mockResolvedValue(undefined);
    syncAttemptToCloud.mockResolvedValue({ syncedAt: "now", answerKeyStoragePath: null });
  });

  it("uploads and acknowledges every pending snapshot", async () => {
    const result = await flushPendingSyncQueue("student-a");
    expect(syncAttemptToCloud).toHaveBeenCalledTimes(3);
    expect(markAttemptSynced).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ synced: 3, failed: 0, remaining: 3, error: null });
  });

  it("continues other backups when one attempt fails and reports the failure", async () => {
    syncAttemptToCloud.mockRejectedValueOnce(new Error("Storage upload failed"));
    const result = await flushPendingSyncQueue("student-a");
    expect(syncAttemptToCloud).toHaveBeenCalledTimes(3);
    expect(markAttemptSynced).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ synced: 2, failed: 1, remaining: 3, error: "Storage upload failed" });
  });

  it("does not acknowledge a snapshot if its upload fails", async () => {
    syncAttemptToCloud.mockRejectedValueOnce(new Error("Network unavailable"));
    await flushPendingSyncQueue("student-a");
    expect(markAttemptSynced).toHaveBeenCalledTimes(2);
    expect(markAttemptSynced).not.toHaveBeenCalledWith("a", 123);
  });
});
