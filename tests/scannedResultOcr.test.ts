import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/features/omr/pdf", () => ({
  extractTextFromPdf: vi.fn(),
  extractTextFromPdfWithOcr: vi.fn(),
}));

import { extractTextFromPdf, extractTextFromPdfWithOcr } from "../src/features/omr/pdf";
import { parseHistoricalResultPdf } from "../src/features/omr/legacyResultParser";

const textExtractor = vi.mocked(extractTextFromPdf);
const ocrExtractor = vi.mocked(extractTextFromPdfWithOcr);

describe("parseHistoricalResultPdf", () => {
  beforeEach(() => vi.resetAllMocks());

  it("keeps selectable-text parsing as the fast path and does not start OCR", async () => {
    textExtractor.mockResolvedValue(`Test Name: Full Mock
Date: 10 December 2026
Marks Obtained: 540 / 720
Correct: 140
Wrong: 20
Skipped: 20`);

    const result = await parseHistoricalResultPdf(new File(["pdf"], "text-result.pdf", { type: "application/pdf" }));

    expect(result.method).toBe("text");
    expect(result.confidence).toBeNull();
    expect(result.draft.score).toBe(540);
    expect(result.draft.correct).toBe(140);
    expect(ocrExtractor).not.toHaveBeenCalled();
  });

  it("falls back to OCR for scanned PDFs and parses the recognized result summary", async () => {
    textExtractor.mockResolvedValue("");
    ocrExtractor.mockResolvedValue({
      text: `Test Name: Scanned Mock
Date: 10 December 2026
Marks Obtained: -12 / 720
Correct: 30
Wrong: 50
Skipped: 100
Accuracy: 37.5`,
      confidence: 88,
      reportText: `Date & Time: 04/10/2026
Correct: 73
Wrong: 17
Skipped: 90
Marks Obtained: 275 / 720
Accuracy: 81.11%
Maximum Marks: 720
Physics (Q1-45) Correct 0 Wrong 0 Skipped 45 Marks 0 / 180
Chemistry (Q46-90) Correct 0 Wrong 0 Skipped 45 Marks 0 / 180
Botany (Q91-135) Correct 39 Wrong 6 Skipped 0 Marks 150 / 180
Zoology (Q136-180) Correct 34 Wrong 11 Skipped 0 Marks 125 / 180`,
    });
    const onProgress = vi.fn();

    const result = await parseHistoricalResultPdf(
      new File(["scanned-pdf"], "scanned-result.pdf", { type: "application/pdf" }),
      onProgress,
    );

    expect(result.method).toBe("ocr");
    expect(result.confidence).toBe(88);
    expect(result.draft.testName).toBe("scanned result");
    expect(result.draft.examDate).toBe("2026-10-04");
    expect(result.draft.score).toBe(275);
    expect(result.draft.maxMarks).toBe(720);
    expect(result.draft.correct).toBe(73);
    expect(result.draft.wrong).toBe(17);
    expect(result.draft.skipped).toBe(90);
    expect(result.draft.accuracy).toBe(81.11);
    expect(result.draft.subjectStats).toEqual([
      { name: "Physics", correct: 0, wrong: 0, skipped: 45, marks: 0, maxMarks: 180 },
      { name: "Chemistry", correct: 0, wrong: 0, skipped: 45, marks: 0, maxMarks: 180 },
      { name: "Botany", correct: 39, wrong: 6, skipped: 0, marks: 150, maxMarks: 180 },
      { name: "Zoology", correct: 34, wrong: 11, skipped: 0, marks: 125, maxMarks: 180 },
    ]);
    expect(ocrExtractor).toHaveBeenCalledOnce();
    expect(ocrExtractor).toHaveBeenCalledWith(expect.any(File), onProgress);
  });

  it("parses the second generated report sample with a recovered wrong count", async () => {
    textExtractor.mockResolvedValue("");
    ocrExtractor.mockResolvedValue({
      text: "TOTAL 180 CORRECT 69 SKIPPED 90 MARKS 255 / 720",
      confidence: 82,
      reportText: `Date & Time: 03/10/2026
Correct: 69
Wrong: 21
Skipped: 90
Marks Obtained: 255 / 720
Accuracy: 76.67%
Maximum Marks: 720
Physics (Q1-45) Correct 0 Wrong 0 Skipped 45 Marks 0 / 180
Chemistry (Q46-90) Correct 0 Wrong 0 Skipped 45 Marks 0 / 180
Botany (Q91-135) Correct 38 Wrong 7 Skipped 0 Marks 145 / 180
Zoology (Q136-180) Correct 31 Wrong 14 Skipped 0 Marks 110 / 180`,
    });

    const result = await parseHistoricalResultPdf(
      new File(["scanned-pdf"], "MS8.pdf", { type: "application/pdf" }),
    );

    expect(result.draft.testName).toBe("MS8");
    expect(result.draft.examDate).toBe("2026-10-03");
    expect(result.draft.score).toBe(255);
    expect(result.draft.correct).toBe(69);
    expect(result.draft.wrong).toBe(21);
    expect(result.draft.skipped).toBe(90);
    expect(result.draft.accuracy).toBe(76.67);
    expect(result.draft.subjectStats.map(subject => subject.marks)).toEqual([0, 0, 145, 110]);
  });

  it("surfaces OCR failures instead of creating a guessed result", async () => {
    textExtractor.mockResolvedValue("");
    ocrExtractor.mockRejectedValue(new Error("OCR could not recognize readable text in this PDF."));

    await expect(parseHistoricalResultPdf(
      new File(["unreadable"], "unreadable.pdf", { type: "application/pdf" }),
    )).rejects.toThrow("OCR could not recognize readable text");
  });
});
