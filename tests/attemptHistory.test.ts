import { describe, expect, it } from "vitest";
import { mergeAttemptSnapshots } from "../src/features/omr/persistence/history";
import type { LocalAttempt } from "../src/features/omr/types";

function snapshot(id: string, updatedAt: number, createdAt = updatedAt): LocalAttempt {
  return {
    id, userId: "student-1", stage: "result", createdAt, updatedAt,
    answers: [], keyAnswers: [], starred: [], review: [],
    marking: { correct: 4, wrong: -1, unattempted: 0 },
    timerPaused: true, remainingSeconds: 0, deadlineAt: null,
    answerKeyFile: null, extractedText: "", extractionMessage: "", result: null,
  };
}

describe("mergeAttemptSnapshots", () => {
  it("keeps the newest snapshot per attempt and orders by latest activity", () => {
    const merged = mergeAttemptSnapshots(
      [snapshot("a", 10), snapshot("b", 20)],
      [snapshot("a", 30), snapshot("c", 15)],
    );
    // Attempt a has the newest snapshot (updatedAt=30), so it must be first.
    expect(merged.map(row => row.id)).toEqual(["a", "b", "c"]);
    expect(merged.find(row => row.id === "a")?.updatedAt).toBe(30);
  });

  it("orders by latest activity rather than creation date", () => {
    const merged = mergeAttemptSnapshots(
      [snapshot("a", 30, 1), snapshot("b", 20, 100)],
      [snapshot("c", 15, 200)],
    );
    expect(merged.map(row => row.id)).toEqual(["a", "b", "c"]);
  });

  it("uses a deterministic ID order when activity timestamps are equal", () => {
    const merged = mergeAttemptSnapshots(
      [snapshot("z", 10), snapshot("a", 10)],
      [],
    );
    expect(merged.map(row => row.id)).toEqual(["a", "z"]);
  });

  it("does not duplicate an attempt found in local and cloud storage", () => {
    expect(mergeAttemptSnapshots([snapshot("a", 10)], [snapshot("a", 10)])).toHaveLength(1);
  });
});
