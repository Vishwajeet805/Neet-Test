import { describe, expect, it } from "vitest";
import type { QuestionResult } from "./constants";
import { countCompletedAnalyses, getQuestionsNeedingAnalysis, MISTAKE_REASONS } from "./mistakeAnalysis";

const rows: QuestionResult[] = [
  { question: 1, userAnswer: 1, correctAnswer: 2, status: "wrong", starred: false, review: false },
  { question: 2, userAnswer: 2, correctAnswer: 2, status: "correct", starred: true, review: false },
  { question: 3, userAnswer: null, correctAnswer: 3, status: "skipped", starred: false, review: true },
  { question: 4, userAnswer: 1, correctAnswer: 1, status: "correct", starred: false, review: false },
  { question: 5, userAnswer: 2, correctAnswer: 3, status: "wrong", starred: true, review: true },
];

describe("post-test mistake analysis", () => {
  it("includes wrong and explicitly flagged questions once", () => {
    expect(getQuestionsNeedingAnalysis(rows).map(row => row.question)).toEqual([1, 2, 3, 5]);
  });
  it("provides all seven root-cause categories", () => {
    expect(MISTAKE_REASONS.map(reason => reason.value)).toEqual([
      "conceptual", "factual", "formula", "calculation", "question-reading", "guessing", "time-pressure",
    ]);
  });
  it("counts only questions with a selected reason as analysed", () => {
    expect(countCompletedAnalyses(rows, { 1: { reason: "conceptual" }, 2: { reason: "" }, 5: { reason: "guessing" } })).toBe(2);
  });
});
