import { useCallback, useEffect, useState } from "react";
import type { HistoricalResult } from "./historicalResults";
import { SUBJECT_KEYS, SUBJECT_LABELS } from "./historicalResults";
import { getAllHistoricalResults } from "./persistence/attemptDb";
import { isCloudSyncConfigured, listCloudHistoricalResults } from "./persistence/cloudSync";

function mergeResults(local: HistoricalResult[], cloud: HistoricalResult[]) {
  const byId = new Map<string, HistoricalResult>();
  for (const row of [...cloud, ...local]) {
    const current = byId.get(row.resultId);
    if (!current || row.importedAt > current.importedAt ||
      (row.importedAt === current.importedAt && row.syncStatus === "pending")) {
      byId.set(row.resultId, row);
    }
  }
  return [...byId.values()].sort((a, b) => {
    const dateA = a.test.date ? new Date(`${a.test.date}T12:00:00`).getTime() : a.importedAt;
    const dateB = b.test.date ? new Date(`${b.test.date}T12:00:00`).getTime() : b.importedAt;
    return dateB - dateA;
  });
}

function downloadJson(fileName: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function HistoricalResultHistory({ userId }: { userId: string }) {
  const [results, setResults] = useState<HistoricalResult[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [warning, setWarning] = useState("");

  const refresh = useCallback(async () => {
    const local = await getAllHistoricalResults(userId) as unknown as HistoricalResult[];
    let cloud: HistoricalResult[] = [];
    if (isCloudSyncConfigured()) {
      try {
        cloud = await listCloudHistoricalResults(userId);
        setWarning("");
      } catch (reason) {
        setWarning(reason instanceof Error ? reason.message : "Cloud history could not refresh.");
      }
    }
    setResults(mergeResults(local, cloud));
  }, [userId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void refresh().catch(reason => setWarning(reason instanceof Error ? reason.message : "Could not load imported results."))
      .finally(() => { if (active) setLoading(false); });
    const handleUpdate = () => { void refresh().catch(reason => setWarning(reason instanceof Error ? reason.message : "Could not refresh imported results.")); };
    window.addEventListener("historical-results-updated", handleUpdate);
    return () => {
      active = false;
      window.removeEventListener("historical-results-updated", handleUpdate);
    };
  }, [refresh]);

  if (loading) return <p className="muted">Loading imported tests…</p>;
  return <>
    {warning && <p className="records-notice">Imported results are available locally. Cloud refresh warning: {warning}</p>}
    {results.map(result => (
      <article className="attempt-card historical-attempt-card" key={result.resultId}>
        <div className="attempt-card-head">
          <div>
            <span className="attempt-date">{result.test.date ?? "Exam date unavailable"}</span>
            <h2>{result.test.name}</h2>
            <small className="historical-source-label">Imported historical test · {result.dataCompleteness.replace("_", " ")} data</small>
          </div>
          <span className="attempt-pill imported">Imported</span>
        </div>
        <div className="attempt-metrics">
          <div><small>Score</small><strong>{result.summary.marks} / {result.test.maxMarks}</strong></div>
          <div><small>Accuracy</small><strong>{result.summary.accuracy === null ? "Unavailable" : `${result.summary.accuracy.toFixed(1)}%`}</strong></div>
          <div><small>Correct</small><strong>{result.summary.correct ?? "—"}</strong></div>
          <div><small>Wrong</small><strong>{result.summary.wrong ?? "—"}</strong></div>
          <div><small>Skipped</small><strong>{result.summary.skipped ?? "—"}</strong></div>
        </div>
        <div className="attempt-card-actions">
          <button type="button" className="secondary" onClick={() => setExpandedId(expandedId === result.resultId ? null : result.resultId)}>
            {expandedId === result.resultId ? "Hide details" : "View test details"}
          </button>
          <button type="button" className="secondary" onClick={() => downloadJson(`${result.test.name.replace(/[^a-z0-9-_]+/gi, "-")}-result.json`, { schemaVersion: "1.0", exportedAt: new Date().toISOString(), results: [result] })}>Export JSON</button>
          <button type="button" className="secondary" onClick={() => { setExpandedId(result.resultId); window.setTimeout(() => window.print(), 100); }}>Print / Save PDF</button>
        </div>
        {expandedId === result.resultId && <div className="historical-json-report">
          <h3>{result.test.name} — Detailed Result</h3>
          <p>{result.test.date ?? "Exam date unavailable"} · {result.summary.marks} / {result.test.maxMarks}</p>
          <div className="historical-json-subjects">
            {SUBJECT_KEYS.map(key => {
              const subject = result.subjects[key];
              return <section key={key}><h4>{SUBJECT_LABELS[key]}</h4><dl>
                {(["correct", "wrong", "skipped", "marks", "maxMarks", "accuracy", "starred", "review"] as const).map(field => (
                  <div key={field}><dt>{field === "starred" ? "Starred" : field === "review" ? "Review" : field}</dt>
                    <dd>{subject[field] === null ? "Unavailable" : field === "accuracy" ? `${subject[field]}%` : subject[field]}</dd></div>
                ))}
              </dl></section>;
            })}
          </div>
          <h4>Question-wise analysis</h4>
          <div className="historical-json-table-wrap"><table><thead><tr><th>Q</th><th>Subject</th><th>Selected</th><th>Correct</th><th>Status</th><th>Marks</th><th>Star</th><th>Review</th></tr></thead>
            <tbody>{result.questions.map(question => <tr key={question.number}>
              <td>{question.number}</td><td>{SUBJECT_LABELS[question.subject]}</td><td>{question.selectedAnswer ?? "Unavailable"}</td>
              <td>{question.correctAnswer ?? "Unavailable"}</td><td>{question.status}</td><td>{question.marksAwarded ?? "Unavailable"}</td>
              <td>{question.starred === null ? "Unavailable" : question.starred ? "Yes" : "No"}</td>
              <td>{question.review === null ? "Unavailable" : question.review ? "Yes" : "No"}</td>
            </tr>)}</tbody>
          </table></div>
        </div>}
      </article>
    ))}
  </>;
}
