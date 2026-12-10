export const TOTAL_QUESTIONS = 180;
export const TEST_DURATION_SECONDS = 180 * 60;
export const OPTIONS = [1, 2, 3, 4] as const;
export const SUBJECTS = [
  { name: "Physics", from: 1, to: 45 },
  { name: "Chemistry", from: 46, to: 90 },
  { name: "Botany", from: 91, to: 135 },
  { name: "Zoology", from: 136, to: 180 },
] as const;
export type OptionValue = (typeof OPTIONS)[number];
export type QuestionStatus = "correct" | "wrong" | "skipped";
export type ResultFilter = "all" | QuestionStatus | "starred" | "review";
export type ExamStage = "home" | "answering" | "key_review" | "result";
export interface MarkingScheme { correct: number; wrong: number; unattempted: number }
export interface QuestionResult {
  question: number; userAnswer: OptionValue | null; correctAnswer: OptionValue | null;
  status: QuestionStatus; starred: boolean; review: boolean;
}
export interface SubjectResult {
  name: string; from: number; to: number; total: number; correct: number; wrong: number;
  skipped: number; marks: number; maxMarks: number; accuracy: number; starred: number; review: number;
}
export interface ExamResult {
  total: number; correct: number; wrong: number; skipped: number; attempted: number;
  marks: number; maxMarks: number; accuracy: number; starredCount: number; reviewCount: number;
  perQuestion: QuestionResult[]; subjectStats: SubjectResult[];
}
