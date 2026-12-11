import { extractTextFromPdf, extractTextFromPdfWithOcr, type PdfOcrProgress } from "./pdf";

export interface ImportedSubjectSummary {
  name: string;
  correct: number | null;
  wrong: number | null;
  skipped: number | null;
  marks: number | null;
  maxMarks: number | null;
}

export interface ImportedResult {
  id: string;
  userId: string;
  testName: string;
  examDate: string | null;
  importedAt: number;
  sourceFileName: string;
  score: number;
  maxMarks: number;
  correct: number | null;
  wrong: number | null;
  skipped: number | null;
  accuracy: number | null;
  subjectStats: ImportedSubjectSummary[];
}

export type ImportedResultDraft = Omit<ImportedResult, "id" | "userId" | "importedAt">;

function labelledValue(text: string, label: RegExp): string | null {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(label);
    if (!match) continue;
    // Strip only a label separator. A leading minus belongs to the numeric value.
    const inline = (match[1] ?? "").replace(/^[:：\s]+/, "").trim();
    if (inline) return inline;
    return lines[index + 1] ?? null;
  }
  return null;
}

function numberFor(text: string, labels: string): number | null {
  const value = labelledValue(text, new RegExp(`(?:${labels})\\s*[:：-]?\\s*(-?\\d+(?:\\.\\d+)?)`, "i"));
  if (!value) return null;
  const match = value.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function parseDate(text: string): string | null {
  const value = labelledValue(text, /(?:date\s*(?:&|and)?\s*time|test\s*date|date)\s*[:：-]?\s*(.*)/i);
  if (!value) return null;

  const numeric = value.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (numeric) {
    const [, day, month, year] = numeric;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const months = "january february march april may june july august september october november december".split(" ");
  const monthAlternation = months.join("|");
  const dayFirst = value.match(new RegExp(`(\\d{1,2})\\s+(${monthAlternation})(?:,?\\s+(\\d{4}))?`, "i"));
  const monthFirst = value.match(new RegExp(`(${monthAlternation})\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?`, "i"));
  if (dayFirst || monthFirst) {
    const match = dayFirst ?? monthFirst!;
    const day = Number(dayFirst ? match[1] : match[2]);
    const monthName = (dayFirst ? match[2] : match[1]).toLowerCase();
    const year = Number(match[3] ?? new Date().getFullYear());
    const month = months.indexOf(monthName) + 1;
    if (month < 1 || day < 1 || day > new Date(year, month, 0).getDate()) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  // Use local calendar fields rather than UTC serialization to avoid a one-day shift.
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
}

function parseSubjectRows(text: string): ImportedSubjectSummary[] {
  return ["Physics", "Chemistry", "Botany", "Zoology"].flatMap(name => {
    const line = text.split(/\r?\n/).map(row => row.trim()).find(row => new RegExp(name, "i").test(row) && /\d/.test(row));
    if (!line) return [];
    const start = line.toLowerCase().indexOf(name.toLowerCase()) + name.length;
    const tail = line.slice(start);
    const range = tail.match(/Q?\s*\d+\s*[–—-]\s*\d+/i);
    const afterRange = range ? tail.slice((range.index ?? 0) + range[0].length) : tail;
    const marks = afterRange.match(/(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (!marks || marks.index === undefined) return [];
    const counts = afterRange.slice(0, marks.index).match(/\d+/g)?.map(Number) ?? [];
    if (counts.length < 3) return [];
    return [{
      name,
      correct: counts[0],
      wrong: counts[1],
      skipped: counts[2],
      marks: Number(marks[1]),
      maxMarks: Number(marks[2]),
    }];
  });
}

export function parseHistoricalResultText(text: string, sourceFileName: string): ImportedResultDraft {
  const cleanName = sourceFileName.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
  const detectedName = labelledValue(text, /test\s*name\s*[:：-]?\s*(.*)/i);
  const scoreText = labelledValue(text, /(?:marks\s*obtained|total\s*score|your\s*score|score)\s*[:：-]?\s*(-?\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)/i);
  const scoreParts = scoreText?.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  const score = scoreParts[0] ?? numberFor(text, "marks\\s*obtained|total\\s*score|your\\s*score|score");
  const maxMarks = scoreParts[1] ?? numberFor(text, "maximum\\s*marks|max\\s*marks");
  return {
    testName: (detectedName && !/^date$/i.test(detectedName) ? detectedName : cleanName).slice(0, 100),
    examDate: parseDate(text),
    sourceFileName,
    score: score ?? 0,
    maxMarks: maxMarks ?? 720,
    correct: numberFor(text, "correct(?:\\s*answers?)?"),
    wrong: numberFor(text, "wrong(?:\\s*answers?)?|incorrect"),
    skipped: numberFor(text, "skipped|unattempted|not\\s*answered"),
    accuracy: numberFor(text, "accuracy"),
    subjectStats: parseSubjectRows(text),
  };
}

export interface HistoricalPdfParseResult {
  draft: ImportedResultDraft;
  method: "text" | "ocr";
  confidence: number | null;
}

export async function parseHistoricalResultPdf(
  file: File,
  onOcrProgress?: (progress: PdfOcrProgress) => void,
): Promise<HistoricalPdfParseResult> {
  const selectableText = await extractTextFromPdf(file);
  if (selectableText.trim()) {
    return { draft: parseHistoricalResultText(selectableText, file.name), method: "text", confidence: null };
  }

  const ocr = await extractTextFromPdfWithOcr(file, onOcrProgress);
  return {
    // The generated NEET Answer Checker report has a visual card layout.
    // OCR performs a region-aware first-page pass for that known layout.
    draft: parseHistoricalResultText(ocr.reportText || ocr.text, file.name),
    method: "ocr",
    confidence: ocr.confidence,
  };
}
