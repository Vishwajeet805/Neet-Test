import { TOTAL_QUESTIONS, type OptionValue } from "./constants";

export interface ParsedAnswerKey {
  answers: Array<OptionValue | null>;
  detectedCount: number;
  missingQuestions: number[];
}

/**
 * Parse only answer-shaped rows. PDF headings and prose are deliberately ignored:
 * a line must consist entirely of one or more question/option pairs.
 */
export function parseAnswerKeyText(text: string): ParsedAnswerKey {
  const answers: Array<OptionValue | null> = Array(TOTAL_QUESTIONS).fill(null);
  const found = new Set<number>();
  const pair = /(?:^|[\\s,;|])(?:Q\\s*\\.?\\s*)?(\\d{1,3})\\s*[.)\\-:=]?\\s*\\(?\\s*([1-4])\\s*\\)?(?=$|[\\s,;|])/gi;

  for (const rawLine of text.replace(/\\r/g, "\\n").split("\\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const matches = [...line.matchAll(pair)];
    if (!matches.length) continue;

    // Reject any row that contains headings, labels, or prose around the pairs.
    const residue = line.replace(pair, "").replace(/[\\s,;|()[\\].:=\\-]/g, "");
    if (residue.length > 0) continue;

    for (const match of matches) {
      const question = Number.parseInt(match[1], 10);
      const answer = Number.parseInt(match[2], 10) as OptionValue;
      if (question >= 1 && question <= TOTAL_QUESTIONS && !found.has(question)) {
        answers[question - 1] = answer;
        found.add(question);
      }
    }
  }

  return {
    answers,
    detectedCount: found.size,
    missingQuestions: Array.from({ length: TOTAL_QUESTIONS }, (_, index) => index + 1)
      .filter(question => answers[question - 1] === null),
  };
}
