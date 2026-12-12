import type { ExamResult, ExamStage, MarkingScheme, OptionValue } from "./constants";
export interface MistakeAnalysisEntry {
  reason: string;
  note: string;
  actionPlan: string;
}
export interface LocalAttempt {
  id: string; userId: string; testName?: string; stage: ExamStage; createdAt: number; updatedAt: number;
  answers: Array<OptionValue | null>; keyAnswers: Array<OptionValue | null>;
  starred: number[]; review: number[]; marking: MarkingScheme;
  timerPaused: boolean; remainingSeconds: number; deadlineAt: number | null;
  answerKeyFile: { name: string; size: number; blob: Blob; storagePath?: string } | null;
  extractedText: string; extractionMessage: string; result: ExamResult | null;
  mistakeAnalysis?: Record<number, MistakeAnalysisEntry>;
}
