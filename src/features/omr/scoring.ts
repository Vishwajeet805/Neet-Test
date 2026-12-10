import { SUBJECTS, TOTAL_QUESTIONS, type ExamResult, type MarkingScheme, type OptionValue, type QuestionResult, type SubjectResult } from "./constants";
export function calculateResult(
  answers: Array<OptionValue | null>, key: Array<OptionValue | null>,
  starred: number[], review: number[], marking: MarkingScheme,
): ExamResult {
  if (answers.length !== TOTAL_QUESTIONS || key.length !== TOTAL_QUESTIONS) {
    throw new Error("The response sheet and answer key must each contain exactly 180 entries.");
  }
  const stars = new Set(starred), reviews = new Set(review);
  let correct = 0, wrong = 0, skipped = 0, marks = 0;
  const subjectStats: SubjectResult[] = SUBJECTS.map(subject => ({
    ...subject, total: subject.to - subject.from + 1, correct: 0, wrong: 0, skipped: 0,
    marks: 0, maxMarks: (subject.to - subject.from + 1) * marking.correct,
    accuracy: 0, starred: 0, review: 0,
  }));
  const perQuestion: QuestionResult[] = answers.map((userAnswer, index) => {
    const question = index + 1, correctAnswer = key[index];
    // Match legacy behaviour: an attempted response with a missing key is counted as wrong.
    const status = userAnswer === null ? "skipped" : userAnswer === correctAnswer && correctAnswer !== null ? "correct" : "wrong";
    if (status === "correct") { correct += 1; marks += marking.correct; }
    else if (status === "wrong") { wrong += 1; marks += marking.wrong; }
    else { skipped += 1; marks += marking.unattempted; }
    const starredQuestion = stars.has(question), reviewQuestion = reviews.has(question);
    const subject = subjectStats.find(item => question >= item.from && question <= item.to);
    if (subject) {
      subject[status] += 1;
      subject.marks += status === "correct" ? marking.correct : status === "wrong" ? marking.wrong : marking.unattempted;
      if (starredQuestion) subject.starred += 1;
      if (reviewQuestion) subject.review += 1;
    }
    return { question, userAnswer, correctAnswer, status, starred: starredQuestion, review: reviewQuestion };
  });
  subjectStats.forEach(subject => {
    const attemptedInSubject = subject.correct + subject.wrong;
    subject.accuracy = attemptedInSubject ? subject.correct / attemptedInSubject * 100 : 0;
  });
  const attempted = correct + wrong;
  return {
    total: TOTAL_QUESTIONS, correct, wrong, skipped, attempted,
    marks: Math.round(marks * 100) / 100, maxMarks: TOTAL_QUESTIONS * marking.correct,
    accuracy: attempted ? correct / attempted * 100 : 0,
    starredCount: stars.size, reviewCount: reviews.size, perQuestion, subjectStats,
  };
}
