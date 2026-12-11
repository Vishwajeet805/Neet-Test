import { useEffect, useMemo, useState } from "react";
import type { HistoricalResult, HistoricalResultsExport } from "./historicalResults";
import { createHistoricalResultTemplate, exportHistoricalResults, parseHistoricalResultsJson, SUBJECT_KEYS, SUBJECT_LABELS } from "./historicalResults";
import { getAllHistoricalResults, saveHistoricalResultLocal } from "./persistence/attemptDb";
import { isCloudSyncConfigured, listCloudHistoricalResults, saveHistoricalResultToCloud } from "./persistence/cloudSync";
import "./historical-results.css";

function downloadJson(fileName: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
function mergeResults(local: HistoricalResult[], cloud: HistoricalResult[]) {
  const byId = new Map<string, HistoricalResult>();
  for (const row of [...cloud, ...local]) {
    const current = byId.get(row.resultId);
    if (!current || row.importedAt > current.importedAt || (row.importedAt === current.importedAt && row.syncStatus === "pending")) byId.set(row.resultId, row);
  }
  return [...byId.values()].sort((a, b) => b.importedAt - a.importedAt);
}
const numberOrDash = (value: number | null) => value === null ? "Unavailable" : String(value);
function templateExport(): HistoricalResultsExport {
  return {
    schemaVersion: "1.0",
    exportedAt: new Date().toISOString(),
    results: Array.from({ length: 8 }, (_, index) => {
      const row = createHistoricalResultTemplate(`MS${index + 1}`);
      return { ...row, importedAt: Date.now() };
    }),
  };
}

export function JsonHistoricalResults({ userId }: { userId: string }) {
  const [results, setResults] = useState<HistoricalResult[]>([]);
  const [pending, setPending] = useState<HistoricalResultsExport | null>(null);
  const [duplicates, setDuplicates] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const cloudEnabled = isCloudSyncConfigured();

  const refresh = async () => {
    const local = await getAllHistoricalResults(userId) as unknown as HistoricalResult[];
    let cloud: HistoricalResult[] = [];
    if (cloudEnabled) {
      try { cloud = await listCloudHistoricalResults(userId); }
      catch (reason) { setMessage(`Cloud refresh unavailable; showing local records. ${reason instanceof Error ? reason.message : ""}`); }
    }
    setResults(mergeResults(local, cloud));
  };
  useEffect(() => {
    let active = true;
    setLoading(true);
    void refresh().catch(reason => setError(reason instanceof Error ? reason.message : "Could not load historical results."))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);

  const fullCount = useMemo(() => results.filter(row => row.dataCompleteness === "full").length, [results]);
  const parseFile = async (file?: File) => {
    if (!file) return;
    setError(""); setMessage("");
    try {
      const parsed = parseHistoricalResultsJson(await file.text());
      const existing = new Set(results.map(row => row.resultId));
      const duplicateIds = parsed.results.filter(row => existing.has(row.resultId)).map(row => row.resultId);
      const fresh = parsed.results.filter(row => !existing.has(row.resultId));
      setDuplicates(duplicateIds);
      setPending({ ...parsed, results: fresh });
      setMessage(`Validated ${parsed.results.length} result(s). ${fresh.length} new; ${duplicateIds.length} duplicate(s) will be skipped. No data has been saved yet.`);
    } catch (reason) {
      setPending(null); setDuplicates([]);
      setError(reason instanceof Error ? reason.message : "Could not validate this JSON file.");
    }
  };
  const confirmImport = async () => {
    if (!pending || pending.results.length === 0) return;
    setBusy(true); setError(""); setMessage("");
    let saved = 0, backedUp = 0;
    try {
      for (const draft of pending.results) {
        const result = {
          ...draft,
          userId,
          importedAt: typeof draft.importedAt === "number" ? draft.importedAt : Date.now(),
          syncStatus: "pending" as const,
        } as HistoricalResult;
        // Local persistence is the source of truth; cloud failure never discards this copy.
        await saveHistoricalResultLocal(result);
        saved += 1;
        if (cloudEnabled) {
          try {
            await saveHistoricalResultToCloud(result);
            await saveHistoricalResultLocal({ ...result, syncStatus: "synced" });
            backedUp += 1;
          } catch {
            // Leave the local record marked pending for a later retry.
          }
        }
      }
      setPending(null);
      setMessage(`Imported ${saved} result(s) locally. ${backedUp} backed up to Supabase; ${saved - backedUp} remain local and can be retried.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Import stopped because local storage failed. Already saved records were retained.");
      await refresh();
    } finally { setBusy(false); }
  };
  const retryPending = async () => {
    if (!cloudEnabled || busy) return;
    setBusy(true); setMessage(""); setError("");
    let synced = 0;
    try {
      for (const result of results.filter(row => row.syncStatus === "pending")) {
        try {
          await saveHistoricalResultToCloud(result);
          await saveHistoricalResultLocal({ ...result, syncStatus: "synced" });
          synced += 1;
        } catch (reason) {
          setMessage(reason instanceof Error ? reason.message : "Some backups remain pending.");
        }
      }
      await refresh();
      setMessage(`Backed up ${synced} historical result(s). Other records remain safely saved on this device.`);
    } finally { setBusy(false); }
  };
  const exportOne = (result: HistoricalResult) => downloadJson(`${result.test.name.replace(/[^a-z0-9-_]+/gi, "-")}-result.json`, exportHistoricalResults([result]));
  const exportAll = () => downloadJson("neet-practice-historical-results.json", exportHistoricalResults(results));

  return <section className="historical-json">
    <div className="historical-json-head">
      <div><h2>Historical results</h2><p>Import and export detailed result records using the versioned NEET.practice JSON format.</p></div>
      <div className="historical-json-actions">
        <button type="button" className="secondary" onClick={() => downloadJson("neet-practice-8-results-template.json", templateExport())}>Download 8-result template</button>
        <button type="button" onClick={exportAll} disabled={!results.length}>Export all JSON</button>
        <label className="json-file-button">Import JSON<input type="file" accept="application/json,.json" disabled={busy} onChange={event => { void parseFile(event.target.files?.[0]); event.currentTarget.value = ""; }}/></label>
      </div>
    </div>
    <p className="historical-json-note">JSON is the source of truth. Results are saved to this device first, then backed up to your private Supabase account. No PDF or JSON files are uploaded to Storage.</p>
    {message && <p className="historical-json-message" role="status">{message}</p>}
    {error && <p className="historical-json-error" role="alert">{error}</p>}
    {pending && <div className="historical-json-preview">
      <h3>Confirm JSON import</h3>
      <p>{pending.results.length} new record(s) will be added. Existing result IDs are never overwritten.</p>
      <div className="historical-json-preview-list">{pending.results.map(row => <span key={row.resultId}>{row.test.name} · {row.test.date ?? "Date unavailable"} · {row.summary.marks}/{row.test.maxMarks}</span>)}</div>
      <div className="historical-json-actions"><button className="secondary" type="button" onClick={() => setPending(null)}>Cancel</button><button type="button" onClick={() => void confirmImport()} disabled={busy || !pending.results.length}>{busy ? "Importing…" : `Confirm import ${pending.results.length} result(s)`}</button></div>
    </div>}
    {duplicates.length > 0 && <p className="historical-json-note">{duplicates.length} duplicate result ID(s) detected and skipped.</p>}
    <div className="historical-json-list-head"><h3>Saved result records ({results.length})</h3>{cloudEnabled && results.some(row => row.syncStatus === "pending") && <button className="secondary" type="button" onClick={() => void retryPending()} disabled={busy}>{busy ? "Syncing…" : "Retry pending backups"}</button>}</div>
    {loading ? <p className="muted">Loading historical results…</p> : results.length === 0
      ? <p className="muted">No historical JSON results yet. Download the 8-result template, fill it with verified MS1–MS8 values, then import it.</p>
      : results.map(result => <article className="historical-json-card" key={result.resultId}>
        <div className="historical-json-card-head">
          <div><strong>{result.test.name}</strong><small>{result.test.date ?? "Date unavailable"} · {result.dataCompleteness.replace("_", " ")} data</small></div>
          <div className="historical-json-score"><b>{result.summary.marks}</b><span>/ {result.test.maxMarks}</span></div>
        </div>
        <div className="historical-json-meta"><span>{numberOrDash(result.summary.correct)} correct</span><span>{numberOrDash(result.summary.wrong)} wrong</span><span>{numberOrDash(result.summary.skipped)} skipped</span><span>{result.summary.accuracy === null ? "Accuracy unavailable" : `${result.summary.accuracy.toFixed(2)}% accuracy`}</span><span>{result.syncStatus === "synced" ? "Cloud backed up" : "Saved locally · backup pending"}</span></div>
        <div className="historical-json-actions"><button className="secondary" type="button" onClick={() => setExpandedId(expandedId === result.resultId ? null : result.resultId)}>{expandedId === result.resultId ? "Hide report" : "Open detailed report"}</button><button className="secondary" type="button" onClick={() => exportOne(result)}>Download JSON</button><button className="secondary" type="button" onClick={() => { setExpandedId(result.resultId); window.setTimeout(() => window.print(), 100); }}>Print / Save PDF</button></div>
        {expandedId === result.resultId && <div className="historical-json-report">
          <h3>{result.test.name} — Detailed Result</h3>
          <p>{result.test.date ?? "Exam date unavailable"} · {result.summary.marks} / {result.test.maxMarks}</p>
          <div className="historical-json-subjects">{SUBJECT_KEYS.map(key => { const s = result.subjects[key]; return <section key={key}><h4>{SUBJECT_LABELS[key]}</h4><dl>{(["correct","wrong","skipped","marks","maxMarks","accuracy","starred","review"] as const).map(field => <div key={field}><dt>{field === "starred" ? "Starred" : field === "review" ? "Review" : field}</dt><dd>{s[field] === null ? "Unavailable" : field === "accuracy" ? `${s[field]}%` : s[field]}</dd></div>)}</dl></section>; })}</div>
          <h4>Question-wise analysis</h4><div className="historical-json-table-wrap"><table><thead><tr><th>Q</th><th>Subject</th><th>Selected</th><th>Correct</th><th>Status</th><th>Marks</th><th>Star</th><th>Review</th></tr></thead><tbody>{result.questions.map(q => <tr key={q.number}><td>{q.number}</td><td>{SUBJECT_LABELS[q.subject]}</td><td>{q.selectedAnswer ?? "Unavailable"}</td><td>{q.correctAnswer ?? "Unavailable"}</td><td>{q.status}</td><td>{q.marksAwarded ?? "Unavailable"}</td><td>{q.starred === null ? "Unavailable" : q.starred ? "Yes" : "No"}</td><td>{q.review === null ? "Unavailable" : q.review ? "Yes" : "No"}</td></tr>)}</tbody></table></div>
        </div>}
      </article>)}
    <span className="sr-only">{fullCount} complete question-level reports available.</span>
  </section>;
}
