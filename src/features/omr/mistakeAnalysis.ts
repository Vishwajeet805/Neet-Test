import type { QuestionResult } from "./constants";

export const MISTAKE_REASONS = [
  { value: "conceptual", label: "Conceptual error", description: "The underlying concept was not clear." },
  { value: "factual", label: "Factual error", description: "A NCERT line, fact, exception or example was not remembered." },
  { value: "formula", label: "Formula error", description: "The formula was forgotten or applied incorrectly." },
  { value: "calculation", label: "Calculation error", description: "A calculation, unit, sign or approximation went wrong." },
  { value: "question-reading", label: "Question-reading error", description: "A NOT / incorrect / except, statement or option was misread." },
  { value: "guessing", label: "Guessing error", description: "The answer was marked without sufficient confidence." },
  { value: "time-pressure", label: "Time-pressure error", description: "The question was known but could not be solved under time pressure." },
] as const;

export type MistakeReason = typeof MISTAKE_REASONS[number]["value"];
export type MistakeAnalysisDraft = { reason: MistakeReason | ""; note: string; actionPlan: string };
export const emptyMistakeAnalysis = (): MistakeAnalysisDraft => ({ reason: "", note: "", actionPlan: "" });

/** Wrong answers and questions explicitly starred/flagged for review need reflection. */
export function getQuestionsNeedingAnalysis(rows: QuestionResult[]): QuestionResult[] {
  return rows.filter(row => row.status === "wrong" || row.starred || row.review);
}

export function countCompletedAnalyses(rows: QuestionResult[], analyses: Record<number, { reason?: string }>): number {
  return getQuestionsNeedingAnalysis(rows).filter(row => Boolean(analyses[row.question]?.reason)).length;
}
