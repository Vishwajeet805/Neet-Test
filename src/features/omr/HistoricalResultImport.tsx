import { useEffect, useState } from "react";
import type { ImportedResult, ImportedResultDraft } from "./legacyResultParser";
import { parseHistoricalResultPdf } from "./legacyResultParser";
import type { PdfOcrProgress } from "./pdf";
import { listCloudImportedResults, saveImportedResultToCloud } from "./persistence/cloudSync";
import "./legacy-import.css";

export function HistoricalResultImport({ userId }: { userId: string }) {
  const [rows, setRows] = useState<ImportedResult[]>([]);
  const [draft, setDraft] = useState<ImportedResultDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [ocrProgress, setOcrProgress] = useState<PdfOcrProgress | null>(null);

  const refresh = async () => {
    try { setRows(await listCloudImportedResults(userId)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load imported results."); }
  };
  useEffect(() => { void refresh(); }, [userId]);

  const parseFile = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(""); setMessage("");
    try {
      setOcrProgress(null);
      const result = await parseHistoricalResultPdf(file, setOcrProgress);
      setDraft(result.draft);
      if (result.method === "ocr") {
        const confidence = Math.round(result.confidence ?? 0);
        setMessage(confidence < 70
          ? `OCR finished with low confidence (${confidence}%). Carefully verify every field; incorrect values must be corrected before importing.`
          : `Scanned PDF OCR completed (${confidence}% average confidence). Verify every value below before importing.`);
      } else {
        setMessage("PDF text extracted. Verify every value below before importing; uncertain fields can be corrected manually.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not read this result PDF.");
    } finally { setBusy(false); setOcrProgress(null); }
  };

  const update = <K extends keyof ImportedResultDraft,>(key: K, value: ImportedResultDraft[K]) => {
    setDraft(current => current ? { ...current, [key]: value } : current);
  };
  const updateSubject = (index: number, key: "correct" | "wrong" | "skipped" | "marks" | "maxMarks", raw: string) => {
    const value = raw === "" ? null : Number(raw);
    setDraft(current => current ? { ...current, subjectStats: current.subjectStats.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: value } : row) } : current);
  };
  const save = async () => {
    if (!draft) return;
    if (!draft.testName.trim() || draft.testName.length > 100) { setError("Enter a test name of 1–100 characters."); return; }
    if (!Number.isFinite(draft.score) || !Number.isFinite(draft.maxMarks) || draft.maxMarks <= 0 || draft.score < -draft.maxMarks || draft.score > draft.maxMarks) {
      setError("Enter a valid score between negative maximum marks and the maximum marks."); return;
    }
    setSaving(true); setError(""); setMessage("");
    try {
      await saveImportedResultToCloud({
        ...draft,
        id: crypto.randomUUID(),
        userId,
        importedAt: Date.now(),
        examDate: draft.examDate || null,
      });
      setDraft(null);
      setMessage("Historical result added to your account history.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this imported result to your account.");
    } finally { setSaving(false); }
  };

  return <section className="legacy-import">
    <div className="legacy-import-head"><div><h2>Historical results</h2><p>Import previous result PDFs into this account. Imported summaries stay separate from live OMR attempts.</p></div>
      <label className="legacy-import-file">{busy ? "Processing PDF…" : "Import result PDF"}<input type="file" accept="application/pdf,.pdf" disabled={busy || saving} onChange={event => { void parseFile(event.target.files?.[0]); event.currentTarget.value = ""; }}/></label>
    </div>
    {message && <p className="legacy-import-message" role="status">{message}</p>}
    {ocrProgress && <div className="legacy-import-message" role="status" aria-live="polite">
      <strong>Scanned PDF OCR: page {ocrProgress.page} of {ocrProgress.totalPages}</strong>
      <p>{ocrProgress.stage}</p>
      <progress max="100" value={Math.round(ocrProgress.progress * 100)} />
      <small>OCR runs in this browser. The PDF itself is not uploaded.</small>
    </div>}
    {error && <p className="legacy-import-error" role="alert">{error}</p>}
    {draft && <div className="legacy-import-preview">
      <h3>Review before importing</h3>
      <p className="muted">Only the reviewed summary is saved. The original PDF is not uploaded or retained.</p>
      <div className="legacy-import-fields">
        <label>Test name<input value={draft.testName} maxLength={100} onChange={event => update("testName", event.target.value)}/></label>
        <label>Exam date<input type="date" value={draft.examDate ?? ""} onChange={event => update("examDate", event.target.value || null)}/></label>
        <label>Score<input type="number" min={-draft.maxMarks} max={draft.maxMarks} step="0.25" value={draft.score} onChange={event => update("score", Number(event.target.value))}/></label>
        <label>Maximum marks<input type="number" step="0.25" value={draft.maxMarks} onChange={event => update("maxMarks", Number(event.target.value))}/></label>
        <label>Correct<input type="number" min="0" value={draft.correct ?? ""} onChange={event => update("correct", event.target.value === "" ? null : Number(event.target.value))}/></label>
        <label>Wrong<input type="number" min="0" value={draft.wrong ?? ""} onChange={event => update("wrong", event.target.value === "" ? null : Number(event.target.value))}/></label>
        <label>Skipped<input type="number" min="0" value={draft.skipped ?? ""} onChange={event => update("skipped", event.target.value === "" ? null : Number(event.target.value))}/></label>
        <label>Accuracy %<input type="number" min="0" max="100" step="0.01" value={draft.accuracy ?? ""} onChange={event => update("accuracy", event.target.value === "" ? null : Number(event.target.value))}/></label>
      </div>
      <p className="legacy-import-source">Source: {draft.sourceFileName} · Subject rows detected: {draft.subjectStats.length}</p>
      {draft.subjectStats.length > 0 && <div className="legacy-import-subject-editor"><h4>Subject-wise values — review and correct</h4>{draft.subjectStats.map((subject, index) => <div className="legacy-import-subject-row" key={subject.name}><strong>{subject.name}</strong>{(["correct", "wrong", "skipped", "marks", "maxMarks"] as const).map(key => <label key={key}>{key === "maxMarks" ? "Max marks" : key}<input type="number" min={key === "marks" ? -(subject.maxMarks ?? 720) : 0} max={key === "marks" ? (subject.maxMarks ?? 720) : undefined} step="0.25" value={subject[key] ?? ""} onChange={event => updateSubject(index, key, event.target.value)}/></label>)}</div>)}</div>}
      <div className="legacy-import-actions"><button type="button" onClick={() => setDraft(null)} className="legacy-import-cancel">Cancel</button><button type="button" onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Confirm & add to history"}</button></div>
    </div>}
    <div className="legacy-import-list">
      <h3>Imported result records ({rows.length})</h3>
      {rows.length === 0 ? <p className="muted">No historical PDFs imported yet.</p> : rows.map(row => <article key={row.id}>
        <div className="legacy-import-record-main"><strong>{row.testName}</strong><small>{row.examDate || "Date not recorded"} · Imported {new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(row.importedAt))}</small><small>{row.correct ?? "—"} correct · {row.wrong ?? "—"} wrong · {row.skipped ?? "—"} skipped · {row.accuracy === null ? "—" : `${row.accuracy}%`} accuracy</small>{row.subjectStats.length > 0 && <small>{row.subjectStats.map(subject => `${subject.name}: ${subject.marks ?? "—"}/${subject.maxMarks ?? "—"}`).join(" · ")}</small>}</div>
        <b>{row.score} / {row.maxMarks}</b>
      </article>)}
    </div>
  </section>;
}
