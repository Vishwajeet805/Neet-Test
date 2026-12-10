import { describe, expect, it } from "vitest";
import { calculateResult } from "../src/features/omr/scoring";
const scheme = { correct: 4, wrong: -1, unattempted: 0 };
describe("calculateResult", () => {
  it("calculates correct, wrong, blank, and per-subject totals", () => {
    const answers = Array(180).fill(null); const key = Array(180).fill(1);
    answers[0] = 1; answers[1] = 2;
    const result = calculateResult(answers, key, [1], [2], scheme);
    expect([result.correct, result.wrong, result.skipped, result.marks]).toEqual([1, 1, 178, 3]);
    expect(result.subjectStats.map(subject => subject.total)).toEqual([45, 45, 45, 45]);
    expect(result.subjectStats.reduce((sum, subject) => sum + subject.correct + subject.wrong + subject.skipped, 0)).toBe(180);
  });
  it("treats an attempted response with a missing key as wrong (legacy rule)", () => {
    const answers = Array(180).fill(null); const key = Array(180).fill(1);
    answers[4] = 4; key[4] = null;
    expect(calculateResult(answers, key, [], [], scheme).wrong).toBe(1);
  });
  it("returns zero accuracy when no question is attempted", () => {
    expect(calculateResult(Array(180).fill(null), Array(180).fill(1), [], [], scheme).accuracy).toBe(0);
  });
  it("rejects malformed response/key lengths", () => {
    expect(() => calculateResult([], [], [], [], scheme)).toThrow(/exactly 180/);
  });
});
