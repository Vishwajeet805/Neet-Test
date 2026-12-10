import { TOTAL_QUESTIONS, type OptionValue } from "./constants";
export interface ParsedAnswerKey {
  answers: Array<OptionValue | null>; detectedCount: number; missingQuestions: number[];
}
export function parseAnswerKeyText(text: string): ParsedAnswerKey {
  const answers: Array<OptionValue | null> = Array(TOTAL_QUESTIONS).fill(null);
  const found = new Set<number>();
  // Intentionally matches the legacy parser's supported patterns and first-match-wins rule.
  const expression = /Q?\.?\s*(\d{1,3})\s*[\.\)\-:=]?\s*\(?\s*([1-4])\s*\)?/g;
  let match: RegExpExecArray | null;
  while ((match = expression.exec(text)) !== null) {
    const question = Number.parseInt(match[1], 10);
    const answer = Number.parseInt(match[2], 10) as OptionValue;
    if (question >= 1 && question <= TOTAL_QUESTIONS && !found.has(question)) {
      answers[question - 1] = answer;
      found.add(question);
    }
  }
  return {
    answers, detectedCount: found.size,
    missingQuestions: Array.from({ length: TOTAL_QUESTIONS }, (_, index) => index + 1).filter(q => answers[q - 1] === null),
  };
}
