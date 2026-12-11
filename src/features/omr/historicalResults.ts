export const HISTORICAL_RESULT_SCHEMA_VERSION = "1.0" as const;
export type SubjectKey = "physics" | "chemistry" | "botany" | "zoology";
export type AnswerOption = "A" | "B" | "C" | "D";
export type QuestionStatus = "correct" | "wrong" | "skipped" | "unavailable";

export interface SubjectMetrics {
  correct: number | null;
  wrong: number | null;
  skipped: number | null;
  marks: number | null;
  maxMarks: number | null;
  accuracy: number | null;
  starred: number | null;
  review: number | null;
}
export interface HistoricalQuestion {
  number: number;
  subject: SubjectKey;
  selectedAnswer: AnswerOption | null;
  correctAnswer: AnswerOption | null;
  status: QuestionStatus;
  marksAwarded: number | null;
  starred: boolean | null;
  review: boolean | null;
}
export interface HistoricalResult {
  schemaVersion: typeof HISTORICAL_RESULT_SCHEMA_VERSION;
  resultId: string;
  userId: string;
  test: { name: string; date: string | null; totalQuestions: 180; maxMarks: number };
  summary: {
    correct: number | null; wrong: number | null; skipped: number | null;
    attempted: number | null; marks: number; accuracy: number | null;
    starred: number | null; review: number | null;
  };
  subjects: Record<SubjectKey, SubjectMetrics>;
  questions: HistoricalQuestion[];
  dataCompleteness: "full" | "summary_only" | "partial";
  importedAt: number;
  syncStatus: "pending" | "synced";
}
export interface HistoricalResultsExport {
  schemaVersion: typeof HISTORICAL_RESULT_SCHEMA_VERSION;
  exportedAt: string;
  results: Array<Omit<HistoricalResult, "userId" | "syncStatus">>;
}
export const SUBJECT_KEYS: SubjectKey[] = ["physics", "chemistry", "botany", "zoology"];
export const SUBJECT_LABELS: Record<SubjectKey, string> = {
  physics: "Physics", chemistry: "Chemistry", botany: "Botany", zoology: "Zoology",
};
export function emptySubjectMetrics(): SubjectMetrics {
  return { correct: null, wrong: null, skipped: null, marks: null, maxMarks: null, accuracy: null, starred: null, review: null };
}
export function subjectForQuestion(number: number): SubjectKey {
  if (number <= 45) return "physics";
  if (number <= 90) return "chemistry";
  if (number <= 135) return "botany";
  return "zoology";
}
export function createQuestionRows(): HistoricalQuestion[] {
  return Array.from({ length: 180 }, (_, index) => ({
    number: index + 1, subject: subjectForQuestion(index + 1),
    selectedAnswer: null, correctAnswer: null, status: "unavailable",
    marksAwarded: null, starred: null, review: null,
  }));
}
export function createHistoricalResultTemplate(name = "MS1"): Omit<HistoricalResult, "userId" | "importedAt" | "syncStatus"> {
  return {
    schemaVersion: HISTORICAL_RESULT_SCHEMA_VERSION,
    resultId: crypto.randomUUID(),
    test: { name, date: null, totalQuestions: 180, maxMarks: 720 },
    summary: { correct: null, wrong: null, skipped: null, attempted: null, marks: 0, accuracy: null, starred: null, review: null },
    subjects: { physics: emptySubjectMetrics(), chemistry: emptySubjectMetrics(), botany: emptySubjectMetrics(), zoology: emptySubjectMetrics() },
    questions: createQuestionRows(),
    dataCompleteness: "partial",
  };
}
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const nullableNumber = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value));
const validOption = (value: unknown) => value === null || value === "A" || value === "B" || value === "C" || value === "D";

export function validateHistoricalResult(value: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(value)) return ["Each result must be a JSON object."];
  if (value.schemaVersion !== HISTORICAL_RESULT_SCHEMA_VERSION) errors.push("Unsupported result schemaVersion.");
  if (typeof value.resultId !== "string" || !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value.resultId)) errors.push("resultId must be a UUID.");
  if (!isRecord(value.test) || typeof value.test.name !== "string" || !value.test.name.trim() || value.test.name.length > 100) errors.push("test.name must contain 1–100 characters.");
  if (!isRecord(value.test) || value.test.totalQuestions !== 180) errors.push("test.totalQuestions must be 180.");
  if (!isRecord(value.test) || typeof value.test.maxMarks !== "number" || !Number.isFinite(value.test.maxMarks) || value.test.maxMarks <= 0) errors.push("test.maxMarks must be greater than zero.");
  if (!isRecord(value.test) || !(value.test.date === null || (typeof value.test.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.test.date)))) errors.push("test.date must be YYYY-MM-DD or null.");
  if (!isRecord(value.summary)) errors.push("summary object is required.");
  else {
    for (const key of ["correct", "wrong", "skipped", "attempted", "starred", "review"] as const) {
      if (!nullableNumber(value.summary[key]) || (typeof value.summary[key] === "number" && (value.summary[key] as number) < 0)) errors.push(`summary.${key} must be a non-negative number or null.`);
    }
    if (typeof value.summary.marks !== "number" || !Number.isFinite(value.summary.marks)) errors.push("summary.marks must be a finite number.");
    if (!nullableNumber(value.summary.accuracy) || (typeof value.summary.accuracy === "number" && (value.summary.accuracy < 0 || value.summary.accuracy > 100))) errors.push("summary.accuracy must be 0–100 or null.");
  }
  if (!isRecord(value.subjects)) errors.push("subjects object is required.");
  else for (const key of SUBJECT_KEYS) {
    const subject = value.subjects[key];
    if (!isRecord(subject)) { errors.push(`subjects.${key} is required.`); continue; }
    for (const field of ["correct", "wrong", "skipped", "marks", "maxMarks", "accuracy", "starred", "review"] as const) {
      if (!nullableNumber(subject[field])) errors.push(`subjects.${key}.${field} must be a number or null.`);
    }
  }
  if (!Array.isArray(value.questions) || value.questions.length !== 180) errors.push("questions must contain exactly 180 entries.");
  else value.questions.forEach((question, index) => {
    if (!isRecord(question) || question.number !== index + 1) errors.push(`questions[${index}] must describe question ${index + 1}.`);
    else {
      if (question.subject !== subjectForQuestion(index + 1)) errors.push(`questions[${index}] has an incorrect subject mapping.`);
      if (!validOption(question.selectedAnswer) || !validOption(question.correctAnswer)) errors.push(`questions[${index}] contains an invalid answer option.`);
      if (!["correct", "wrong", "skipped", "unavailable"].includes(String(question.status))) errors.push(`questions[${index}] has an invalid status.`);
      if (!nullableNumber(question.marksAwarded)) errors.push(`questions[${index}].marksAwarded must be a number or null.`);
      if (!(question.starred === null || typeof question.starred === "boolean")) errors.push(`questions[${index}].starred must be boolean or null.`);
      if (!(question.review === null || typeof question.review === "boolean")) errors.push(`questions[${index}].review must be boolean or null.`);
    }
  });
  if (!["full", "summary_only", "partial"].includes(String(value.dataCompleteness))) errors.push("dataCompleteness must be full, partial, or summary_only.");
  return errors;
}
export function parseHistoricalResultsJson(text: string): HistoricalResultsExport {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("The selected file is not valid JSON."); }
  if (!isRecord(parsed) || parsed.schemaVersion !== HISTORICAL_RESULT_SCHEMA_VERSION || !Array.isArray(parsed.results)) {
    throw new Error(`Expected a NEET.practice JSON export with schemaVersion "${HISTORICAL_RESULT_SCHEMA_VERSION}" and a results array.`);
  }
  const ids = new Set<string>();
  const errors = parsed.results.flatMap((row, index) => {
    const rowErrors = validateHistoricalResult(row).map(error => `Result ${index + 1}: ${error}`);
    if (isRecord(row) && typeof row.resultId === "string") {
      if (ids.has(row.resultId)) rowErrors.push(`Result ${index + 1}: duplicate resultId in this file.`);
      ids.add(row.resultId);
    }
    return rowErrors;
  });
  if (errors.length) throw new Error(errors.slice(0, 12).join("\n"));
  return parsed as unknown as HistoricalResultsExport;
}
export function exportHistoricalResults(results: HistoricalResult[]): HistoricalResultsExport {
  return {
    schemaVersion: HISTORICAL_RESULT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    results: results.map(({ userId: _userId, syncStatus: _syncStatus, ...result }) => result),
  };
}
