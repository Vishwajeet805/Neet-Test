import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { LocalAttempt } from "./types";
import { loadAttemptHistory } from "./persistence/history";
import "./records.css";

const formatDate = (value: number) => new Intl.DateTimeFormat(undefined, {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));

export function AttemptDetails({ userId }: { userId: string }) {
  const { attemptId = "" } = useParams();
  const [attempt, setAttempt] = useState<LocalAttempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    loadAttemptHistory(userId).then(result => {
      if (!active) return;
      setAttempt(result.attempts.find(row => row.id === attemptId && row.userId === userId) ?? null);
      setError(result.cloudError ?? "");
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load this attempt.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, attemptId]);

  if (loading) return <div className="wrap records-page"><p>Loading attempt details…</p></div>;
  if (!attempt) return <div className="wrap records-page"><h1>Attempt not found</h1><p className="muted">This attempt may not exist or may not belong to this account.</p><Link to="/history">← Back to history</Link></div>;
  const result = attempt.result;
  return <div className="wrap records-page">
    <p className="eyebrow">ATTEMPT REVIEW</p><h1>{attempt.testName || "NEET OMR Practice"}</h1>
    <p className="muted">{formatDate(attempt.createdAt)} · Last updated {formatDate(attempt.updatedAt)}</p>
    {error && <div className="records-notice">Cloud history warning: {error}</div>}
    <div className="attempt-detail-actions"><Link to="/history">← History</Link><Link className="cta" to={`/exam?attemptId=${encodeURIComponent(attempt.id)}`}>Restore / continue this attempt →</Link></div>
    <section className="attempt-detail-card">
      <h2>{result ? `${result.marks} / ${result.maxMarks} marks` : "Not evaluated yet"}</h2>
      {result ? <div className="attempt-metrics">
        <div><small>Accuracy</small><strong>{result.accuracy.toFixed(2)}%</strong></div>
        <div><small>Correct</small><strong>{result.correct}</strong></div>
        <div><small>Wrong</small><strong>{result.wrong}</strong></div>
        <div><small>Unattempted</small><strong>{result.skipped}</strong></div>
        <div><small>Attempted</small><strong>{result.attempted}</strong></div>
      </div> : <p className="muted">{attempt.answers.filter(Boolean).length}/180 responses recorded. Restore this attempt to continue.</p>}
    </section>
    {result && <>
      <section className="attempt-detail-card"><h2>Subject-wise performance</h2><div className="attempt-subject-grid">{result.subjectStats.map(subject => <article key={subject.name}><h3>{subject.name}</h3><strong>{subject.marks} / {subject.maxMarks}</strong><p>{subject.accuracy.toFixed(1)}% accuracy</p><small>{subject.correct} correct · {subject.wrong} wrong · {subject.skipped} blank</small></article>)}</div></section>
      <section className="attempt-detail-card"><h2>Question-wise responses</h2><div className="attempt-detail-table"><table><thead><tr><th>Q</th><th>Your answer</th><th>Answer key</th><th>Status</th><th>Star</th><th>Review</th></tr></thead><tbody>{result.perQuestion.map(row => <tr key={row.question}><td>{row.question}</td><td>{row.userAnswer ?? "—"}</td><td>{row.correctAnswer ?? "—"}</td><td className={row.status}>{row.status}</td><td>{row.starred ? "★" : "—"}</td><td>{row.review ? "⚑" : "—"}</td></tr>)}</tbody></table></div></section>
    </>}
  </div>;
}
