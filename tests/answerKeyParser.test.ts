import { describe, expect, it } from "vitest";
import { parseAnswerKeyText } from "../src/features/omr/answerKeyParser";

describe("parseAnswerKeyText", () => {
  it("supports legacy one-pair-per-line formats", () => {
    const parsed = parseAnswerKeyText("1. (4)\n2 - 3\n3) 2\nQ4 = 1\n5 4");
    expect(parsed.answers.slice(0, 5)).toEqual([4, 3, 2, 1, 4]);
    expect(parsed.detectedCount).toBe(5);
    expect(parsed.missingQuestions).toHaveLength(175);
  });

  it("ignores headings such as Mock Test 12 and retains Q1 and Q2", () => {
    const parsed = parseAnswerKeyText("Mock Test 12\nAnswer Key\nQ1. 4\nQ2. 2\nQ3. 1");
    expect(parsed.answers.slice(0, 3)).toEqual([4, 2, 1]);
    expect(parsed.detectedCount).toBe(3);
  });

  it("supports multiple answer pairs on one clean row", () => {
    const parsed = parseAnswerKeyText("Q1 2   Q2 3   Q3 4");
    expect(parsed.answers.slice(0, 3)).toEqual([2, 3, 4]);
  });

  it("keeps the first value when a question is duplicated", () => {
    expect(parseAnswerKeyText("Q1=2\n1. (4)").answers[0]).toBe(2);
  });

  it("ignores question numbers outside 1–180", () => {
    const parsed = parseAnswerKeyText("0 2\n181 3");
    expect(parsed.detectedCount).toBe(0);
  });
});
