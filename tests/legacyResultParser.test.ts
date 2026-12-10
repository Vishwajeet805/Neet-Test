import { describe, expect, it } from "vitest";
import { parseHistoricalResultText } from "../src/features/omr/legacyResultParser";

describe("parseHistoricalResultText", () => {
  it("extracts common result summary labels and preserves the source filename", () => {
    const parsed = parseHistoricalResultText(`
Test Name: Full Syllabus Mock 01
Date & Time: 04/10/2026, 01:47
Total Questions: 180
Correct: 73
Wrong: 17
Skipped: 90
Marks Obtained: 275 / 720
Accuracy: 81.11%
`, "mock-01.pdf");
    expect(parsed.testName).toBe("Full Syllabus Mock 01");
    expect(parsed.examDate).toBe("2026-10-04");
    expect(parsed.score).toBe(275);
    expect(parsed.maxMarks).toBe(720);
    expect(parsed.correct).toBe(73);
    expect(parsed.wrong).toBe(17);
    expect(parsed.skipped).toBe(90);
    expect(parsed.accuracy).toBe(81.11);
    expect(parsed.sourceFileName).toBe("mock-01.pdf");
  });

  it("preserves negative scores and month-name dates without UTC day shifts", () => {
    const parsed = parseHistoricalResultText(`
Test Name: Negative Score Mock
Date & Time: 10 December 2026, 09:00
Marks Obtained: -12 / 720
`, "negative-score.pdf");
    expect(parsed.score).toBe(-12);
    expect(parsed.maxMarks).toBe(720);
    expect(parsed.examDate).toBe("2026-12-10");
  });

  it("falls back to the filename and leaves unknown values at safe defaults", () => {
    const parsed = parseHistoricalResultText("A result report without summary fields", "chapter-test.pdf");
    expect(parsed.testName).toBe("chapter test");
    expect(parsed.score).toBe(0);
    expect(parsed.maxMarks).toBe(720);
    expect(parsed.correct).toBeNull();
    expect(parsed.subjectStats).toEqual([]);
  });
});
