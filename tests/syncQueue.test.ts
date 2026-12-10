import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPendingSyncAttempts: vi.fn(),
  markAttemptSynced: vi.fn(),
  syncAttemptToCloud: vi.fn(),
}));

vi.mock("../src/features/omr/persistence/attemptDb", () => ({
  getPendingSyncAttempts: mocks.getPendingSyncAttempts,
  markAttemptSynced: mocks.markAttemptSynced,
}));
vi.mock("../src/features/omr/persistence/cloudSync", () => ({
  syncAttemptToCloud: mocks.syncAttemptToCloud,
}));

import { flushPendingSyncQueue } from "../src/features/omr/persistence/syncQueue";

const attempt = (id: string) => ({ id, updatedAt: 123, userId: "student-a" });

describe("pending cloud backup queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPendingSyncAttempts
      .mockResolvedValueOnce([attempt("a"), attempt("b"), attempt("c")])
      .mockResolvedValue([]);
    mocks.markAttemptSynced.mockResolvedValue(undefined);
    mocks.syncAttemptToCloud.mockResolvedValue({ syncedAt: "now", answerKeyStoragePath: null });
  });

  it("uploads and acknowledges every pending snapshot", async () => {
    const result = await flushPendingSyncQueue("student-a");
    expect(mocks.syncAttemptToCloud).toHaveBeenCalledTimes(3);
    expect(mocks.markAttemptSynced).toHaveBeenCalledTimes(3);
    expect(result).toEqual({ synced: 3, failed: 0, remaining: 0, error: null });
  });

  it("continues other backups when one attempt fails and reports the failure", async () => {
    mocks.syncAttemptToCloud.mockRejectedValueOnce(new Error("Storage upload failed"));
    mocks.getPendingSyncAttempts.mockReset()
      .mockResolvedValueOnce([attempt("a"), attempt("b"), attempt("c")])
      .mockResolvedValueOnce([attempt("a")]);
    const result = await flushPendingSyncQueue("student-a");
    expect(mocks.syncAttemptToCloud).toHaveBeenCalledTimes(3);
    expect(mocks.markAttemptSynced).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ synced: 2, failed: 1, remaining: 1, error: "Storage upload failed" });
  });

  it("does not acknowledge a snapshot if its upload fails", async () => {
    mocks.syncAttemptToCloud.mockRejectedValueOnce(new Error("Network unavailable"));
    mocks.getPendingSyncAttempts.mockReset()
      .mockResolvedValueOnce([attempt("a"), attempt("b"), attempt("c")])
      .mockResolvedValueOnce([attempt("a")]);
    await flushPendingSyncQueue("student-a");
    expect(mocks.markAttemptSynced).toHaveBeenCalledTimes(2);
    expect(mocks.markAttemptSynced).not.toHaveBeenCalledWith("a", 123);
  });
});
