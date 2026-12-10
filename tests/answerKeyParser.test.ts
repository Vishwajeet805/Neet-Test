import { describe, expect, it } from "vitest";
import { parseAnswerKeyText } from "../src/features/omr/answerKeyParser";
describe("parseAnswerKeyText", () => {
  it("supports the legacy text patterns", () => {
    const parsed = parseAnswerKeyText("1. (4)\n2 - 3\n3) 2\nQ4 = 1\n5 4");
    expect(parsed.answers.slice(0, 5)).toEqual([4, 3, 2, 1, 4]);
    expect(parsed.detectedCount).toBe(5);
    expect(parsed.missingQuestions).toHaveLength(175);
  });
  it("keeps the first value when a question is duplicated", () => {
    expect(parseAnswerKeyText("Q1=2\n1. (4)").answers[0]).toBe(2);
  });
  it("ignores question numbers outside 1–180", () => {
    const parsed = parseAnswerKeyText("0 2\n181 3");
    expect(parsed.detectedCount).toBe(0);
  });
});
