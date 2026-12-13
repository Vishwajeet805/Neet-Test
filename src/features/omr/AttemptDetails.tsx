import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { LocalAttempt, MistakeAnalysisEntry } from "./types";
import { loadAttemptHistory } from "./persistence/history";
import { saveAttempt } from "./persistence/attemptDb";
import { flushPendingSyncQueue } from "./persistence/syncQueue";
import { isCloudSyncConfigured } from "./persistence/cloudSync";
import { countCompletedAnalyses, emptyMistakeAnalysis, getQuestionsNeedingAnalysis, MISTAKE_REASONS, type MistakeAnalysisDraft } from "./mistakeAnalysis";
import "./records.css";

const formatDate = (value: number) => new Intl.DateTimeFormat(undefined, {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));

export function AttemptDetails({ userId }: { userId: string }) {
  const { attemptId = "" } = useParams();
  const [attempt, setAttempt] = useState<LocalAttempt | null>(null);
  const [draft, setDraft] = useState<Record<number, MistakeAnalysisDraft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    loadAttemptHistory(userId).then(result => {
      if (!active) return;
      const found = result.attempts.find(row => row.id === attemptId && row.userId === userId) ?? null;
      setAttempt(found);
      setDraft(Object.entries(found?.mistakeAnalysis ?? {}).reduce<Record<number, MistakeAnalysisDraft>>((acc, [key, value]) => { acc[Number(key)] = { ...emptyMistakeAnalysis(), ...value, reason: (MISTAKE_REASONS.some(option => option.value === value.reason) ? value.reason : "") as MistakeAnalysisDraft["reason"] }; return acc; }, {}));
      setError(result.cloudError ?? "");
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load this attempt.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, attemptId]);

  const reviewQuestions = useMemo(() => attempt?.result ? getQuestionsNeedingAnalysis(attempt.result.perQuestion) : [], [attempt]);
  const completed = useMemo(() => attempt?.result ? countCompletedAnalyses(attempt.result.perQuestion, draft) : 0, [attempt, draft]);
  const updateDraft = (question: number, patch: Partial<MistakeAnalysisDraft>) => {
    setDraft(current => ({ ...current, [question]: { ...(current[question] ?? emptyMistakeAnalysis()), ...patch } }));
    setSaveMessage("");
  };
  const saveAnalysis = async () => {
    if (!attempt || saving) return;
    setSaving(true); setSaveMessage("");
    const mistakeAnalysis: Record<number, MistakeAnalysisEntry> = {};
    for (const row of reviewQuestions) {
      const entry = draft[row.question] ?? emptyMistakeAnalysis();
      if (entry.reason || entry.note.trim() || entry.actionPlan.trim()) mistakeAnalysis[row.question] = {
        reason: entry.reason, note: entry.note.trim(), actionPlan: entry.actionPlan.trim(),
      };
    }
    const next: LocalAttempt = { ...attempt, mistakeAnalysis, updatedAt: Date.now() };
    try {
      await saveAttempt(next);
      setAttempt(next);
      setSaveMessage("Analysis saved on this device.");
      if (isCloudSyncConfigured() && navigator.onLine) {
        const sync = await flushPendingSyncQueue(userId);
        if (sync.error) setSaveMessage(`Saved locally. Cloud backup is pending: ${sync.error}`);
        else setSaveMessage("Analysis saved and cloud backup completed.");
      } else if (isCloudSyncConfigured()) setSaveMessage("Saved locally. Cloud backup will retry when you are online.");
      else setSaveMessage("Saved locally. Cloud backup is not configured.");
    } catch (reason) {
      setSaveMessage(reason instanceof Error ? `Save failed: ${reason.message}` : "Analysis could not be saved.");
    } finally { setSaving(false); }
  };

  if (loading) return <div className="wrap records-page"><p>Loading attempt details…</p></div>;
  if (!attempt) return <div className="wrap records-page"><h1>Attempt not found</h1><p className="muted">This attempt may not exist or may not belong to this account.</p><Link to="/history">← Back to history</Link></div>;
  const result = attempt.result;
  return <div className="wrap records-page">
    <p className="eyebrow">ATTEMPT REVIEW</p><h1>{attempt.testName || "NEET.mock OMR Practice"}</h1>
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
      <section className="attempt-detail-card mistake-analysis-section">
        <div className="mistake-analysis-heading"><div><p className="eyebrow">LEARN FROM THIS TEST</p><h2>Mistake analysis</h2><p className="muted">Har wrong ya doubtful question ka actual reason identify karo. Sirf solution dekhna enough nahi hai.</p></div><strong>{completed}/{reviewQuestions.length} analysed</strong></div>
        {reviewQuestions.length === 0 ? <p className="muted">No wrong, starred or review-marked questions need analysis in this attempt.</p> : <div className="mistake-analysis-list">{reviewQuestions.map(row => {
          const entry = draft[row.question] ?? emptyMistakeAnalysis();
          return <article className="mistake-analysis-item" key={row.question}>
            <div className="mistake-question-head"><strong>Question {row.question}</strong><span className={row.status === "wrong" ? "mistake-status wrong" : "mistake-status"}>{row.status === "wrong" ? "Incorrect" : "Doubtful / flagged"}</span></div>
            <p className="muted">Your answer: {row.userAnswer ?? "Not attempted"} · Correct answer: {row.correctAnswer ?? "Unavailable"}</p>
            <label>Why did this happen?
              <select value={entry.reason} onChange={event => updateDraft(row.question, { reason: event.target.value as MistakeAnalysisDraft["reason"] })}>
                <option value="">Select mistake reason</option>
                {MISTAKE_REASONS.map(reason => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
              </select>
            </label>
            <label>What exactly went wrong? (optional)
              <textarea rows={2} value={entry.note} maxLength={500} placeholder="Write the concept, NCERT fact, formula, calculation or reading mistake…" onChange={event => updateDraft(row.question, { note: event.target.value })}/>
            </label>
            <label>What will you do differently next time?
              <textarea rows={2} value={entry.actionPlan} maxLength={500} placeholder="Example: Revise the NCERT paragraph and solve 10 similar questions." onChange={event => updateDraft(row.question, { actionPlan: event.target.value })}/>
            </label>
          </article>;
        })}</div>}
        <div className="mistake-analysis-footer"><button type="button" className="backup-retry" onClick={() => void saveAnalysis()} disabled={saving || reviewQuestions.length === 0}>{saving ? "Saving…" : "Save mistake analysis"}</button>{saveMessage && <p role="status">{saveMessage}</p>}</div>
      </section>
    </>}
  </div>;
}
