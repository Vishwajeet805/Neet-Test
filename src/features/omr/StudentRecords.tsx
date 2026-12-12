import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { LocalAttempt } from "./types";
import { loadAttemptHistory } from "./persistence/history";
import { getPendingSyncAttempts } from "./persistence/attemptDb";
import { flushPendingSyncQueue } from "./persistence/syncQueue";
import { isCloudSyncConfigured, listCloudHistoricalResults } from "./persistence/cloudSync";
import { getAllHistoricalResults } from "./persistence/attemptDb";
import type { HistoricalResult, SubjectKey, SubjectMetrics } from "./historicalResults";
import { SUBJECT_KEYS, SUBJECT_LABELS } from "./historicalResults";
import "./records.css";
import { JsonHistoricalResults } from "./JsonHistoricalResults";
import { HistoricalResultHistory } from "./HistoricalResultHistory";

function useStudentAttempts(userId: string) {
  const [attempts, setAttempts] = useState<LocalAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await loadAttemptHistory(userId);
      setAttempts(result.attempts);
      setError(result.cloudError ?? "");
      return result;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not load attempts.";
      setError(message);
      return { attempts: [], cloudError: message };
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { void refresh(); }, [refresh]);
  return { attempts, loading, error, refresh };
}

const formatDate = (value: number) => new Intl.DateTimeFormat(undefined, {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
}).format(new Date(value));

function statusLabel(attempt: LocalAttempt) {
  if (attempt.stage === "result" && attempt.result) return "Evaluated";
  if (attempt.stage === "key_review") return "Answer key pending";
  if (attempt.stage === "answering") return "In progress";
  return "Not started";
}

export function StudentHistory({ userId }: { userId: string }) {
  const { attempts, loading, error, refresh } = useStudentAttempts(userId);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const cloudConfigured = isCloudSyncConfigured();
  const selected = attempts.filter(attempt => selectedIds.includes(attempt.id)).slice(0, 2);
  const toggleCompare = (id: string) => setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id) : current.length < 2 ? [...current, id] : [current[1], id]);

  const refreshPendingCount = useCallback(async () => {
    try {
      const pending = await getPendingSyncAttempts(userId);
      setPendingCount(pending.length);
    } catch (reason) {
      setSyncMessage(reason instanceof Error ? reason.message : "Could not inspect pending backups.");
    }
  }, [userId]);

  useEffect(() => { void refreshPendingCount(); }, [refreshPendingCount, attempts]);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleRefreshAndSync = async () => {
    if (syncing) return;
    if (!online) {
      setSyncMessage("You are offline. Your attempts remain saved on this device; reconnect to retry cloud backup.");
      return;
    }
    setSyncing(true);
    setSyncMessage("");
    try {
      if (cloudConfigured) {
        const result = await flushPendingSyncQueue(userId);
        setPendingCount(result.remaining);
        if (result.error) {
          setSyncMessage(`Backed up ${result.synced} attempt(s); ${result.failed} backup(s) still need attention. ${result.error}`);
        } else {
          setSyncMessage(result.synced > 0
            ? `Cloud backup complete. ${result.synced} attempt(s) uploaded.`
            : "Cloud history refreshed. No pending backups were found.");
        }
      }
      const history = await refresh();
      await refreshPendingCount();
      if (history.cloudError) setSyncMessage(`Local history is available, but cloud history could not refresh: ${history.cloudError}`);
    } catch (reason) {
      setSyncMessage(reason instanceof Error ? reason.message : "Could not refresh cloud backup.");
      await refreshPendingCount();
    } finally {
      setSyncing(false);
    }
  };

  return <div className="wrap records-page">
    <p className="eyebrow">YOUR PRACTICE RECORDS</p><h1>Test history</h1>
    <p className="muted">Attempts from this device and your private Supabase account backup.</p>
    <JsonHistoricalResults userId={userId} />
    <section className="backup-status" aria-live="polite">
      <div className="backup-status-copy">
        <strong>{!cloudConfigured ? "Cloud backup not configured" : pendingCount > 0 ? `${pendingCount} backup(s) waiting to sync` : "Cloud backup up to date"}</strong>
        <span>{!cloudConfigured
          ? "Your attempts are saved on this device. Connect Supabase to enable account backup."
          : pendingCount > 0
            ? "Pending attempts are safely stored locally and will remain here until cloud backup succeeds."
            : "No pending local backups. You can refresh your account history at any time."}</span>
      </div>
      {cloudConfigured && <button type="button" className="backup-retry" onClick={() => void handleRefreshAndSync()} disabled={syncing || !online}>
        {syncing ? "Syncing…" : online ? "Refresh & sync" : "Offline"}
      </button>}
    </section>
    {syncMessage && <div className="records-sync-message" role="status">{syncMessage}</div>}
    {error && <div className="records-notice">Cloud history could not refresh: {error}. Showing locally saved attempts.</div>}
    {loading ? <div className="records-empty">Loading attempts…</div> : <div className="attempt-list">
      <HistoricalResultHistory userId={userId}/>
      {attempts.length === 0
        ? <div className="records-empty"><h2>No live OMR attempts yet</h2><p>Imported historical tests appear above. New OMR attempts will appear here after you start practising.</p><Link className="cta" to="/exam">Start your first test →</Link></div>
        : attempts.map(attempt => <article className="attempt-card" key={attempt.id}>
        <div className="attempt-card-head"><div><span className="attempt-date">{formatDate(attempt.createdAt)}</span><h2>{attempt.testName || "NEET OMR Practice"}</h2></div><span className={attempt.stage === "result" ? "attempt-pill done" : "attempt-pill"}>{statusLabel(attempt)}</span></div>
        <div className="attempt-card-actions"><label><input type="checkbox" checked={selectedIds.includes(attempt.id)} onChange={() => toggleCompare(attempt.id)} disabled={!selectedIds.includes(attempt.id) && selectedIds.length >= 2}/> Compare</label><Link to={`/history/${attempt.id}`}>View details →</Link><Link to={`/exam?attemptId=${encodeURIComponent(attempt.id)}`}>Restore / continue →</Link></div>
        {attempt.result ? <div className="attempt-metrics">
          <div><small>Score</small><strong>{attempt.result.marks} / {attempt.result.maxMarks}</strong></div>
          <div><small>Accuracy</small><strong>{attempt.result.accuracy.toFixed(1)}%</strong></div>
          <div><small>Correct</small><strong>{attempt.result.correct}</strong></div>
          <div><small>Wrong</small><strong>{attempt.result.wrong}</strong></div>
          <div><small>Unattempted</small><strong>{attempt.result.skipped}</strong></div>
        </div> : <p className="muted">{attempt.answers.filter(answer => answer !== null).length}/180 responses recorded. Continue your saved OMR attempt in the examination workspace.</p>}
      </article>)}
    </div>}
    {selected.length === 2 && <section className="attempt-compare"><div className="compare-heading"><h2>Compare attempts</h2><button type="button" onClick={() => setSelectedIds([])}>Clear selection</button></div><div className="compare-grid"><div>Metric</div><div>{formatDate(selected[0].createdAt)}</div><div>{formatDate(selected[1].createdAt)}</div><div>Score</div><strong>{selected[0].result ? `${selected[0].result.marks} / 720` : "Not evaluated"}</strong><strong>{selected[1].result ? `${selected[1].result.marks} / 720` : "Not evaluated"}</strong><div>Accuracy</div><strong>{selected[0].result ? `${selected[0].result.accuracy.toFixed(1)}%` : "—"}</strong><strong>{selected[1].result ? `${selected[1].result.accuracy.toFixed(1)}%` : "—"}</strong><div>Correct / Wrong / Blank</div><strong>{selected[0].result ? `${selected[0].result.correct} / ${selected[0].result.wrong} / ${selected[0].result.skipped}` : "—"}</strong><strong>{selected[1].result ? `${selected[1].result.correct} / ${selected[1].result.wrong} / ${selected[1].result.skipped}` : "—"}</strong>{["Physics","Chemistry","Botany","Zoology"].map(name => <Fragment key={name}><div>{name} accuracy</div><strong>{selected[0].result?.subjectStats.find(row => row.name === name)?.accuracy.toFixed(1) ?? "—"}%</strong><strong>{selected[1].result?.subjectStats.find(row => row.name === name)?.accuracy.toFixed(1) ?? "—"}%</strong></Fragment>)}</div></section>}
    <div className="records-footer"><span>{attempts.length} saved {attempts.length === 1 ? "attempt" : "attempts"}</span><Link to="/exam">Open OMR workspace →</Link></div>
  </div>;
}

type PerformanceSource = "all" | "imported" | "live";
type PerformanceTest = {
  id: string; name: string; date: number; source: "Imported" | "Live OMR";
  marks: number; maxMarks: number; accuracy: number | null;
  subjects: Partial<Record<SubjectKey, SubjectMetrics>>;
};

function hasHistoricalScoreData(result: HistoricalResult): boolean {
  const summary = result.summary;
  if (result.dataCompleteness === "summary_only" || summary.marks !== 0) return true;
  if ([summary.correct, summary.wrong, summary.skipped, summary.attempted, summary.accuracy].some(value => value !== null)) return true;
  return SUBJECT_KEYS.some(key => {
    const subject = result.subjects[key];
    return [subject.correct, subject.wrong, subject.skipped, subject.marks, subject.accuracy].some(value => value !== null);
  });
}
function accuracyFromCounts(correct: number | null, wrong: number | null): number | null {
  if (correct === null || wrong === null || correct + wrong <= 0) return null;
  return correct / (correct + wrong) * 100;
}
function mergeHistoricalResults(local: HistoricalResult[], cloud: HistoricalResult[]): HistoricalResult[] {
  const byId = new Map<string, HistoricalResult>();
  for (const row of [...cloud, ...local]) {
    const previous = byId.get(row.resultId);
    if (!previous || row.importedAt >= previous.importedAt) byId.set(row.resultId, row);
  }
  return [...byId.values()];
}

export function StudentPerformance({ userId }: { userId: string }) {
  const { attempts, loading, error } = useStudentAttempts(userId);
  const [historical, setHistorical] = useState<HistoricalResult[]>([]);
  const [historicalLoading, setHistoricalLoading] = useState(true);
  const [historicalWarning, setHistoricalWarning] = useState("");
  const [source, setSource] = useState<PerformanceSource>("all");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setHistoricalLoading(true);
      try {
        const local = await getAllHistoricalResults(userId) as unknown as HistoricalResult[];
        let cloud: HistoricalResult[] = [];
        if (isCloudSyncConfigured()) {
          try {
            cloud = await listCloudHistoricalResults(userId);
            if (active) setHistoricalWarning("");
          } catch (reason) {
            if (active) setHistoricalWarning(reason instanceof Error ? reason.message : "Cloud historical results could not refresh.");
          }
        }
        if (active) setHistorical(mergeHistoricalResults(local, cloud));
      } catch (reason) {
        if (active) setHistoricalWarning(reason instanceof Error ? reason.message : "Historical results could not be loaded.");
      } finally {
        if (active) setHistoricalLoading(false);
      }
    };
    void load();
    const refresh = () => { void load(); };
    window.addEventListener("historical-results-updated", refresh);
    return () => { active = false; window.removeEventListener("historical-results-updated", refresh); };
  }, [userId]);

  const tests = useMemo<PerformanceTest[]>(() => {
    const live: PerformanceTest[] = attempts.flatMap(attempt => {
      if (attempt.stage !== "result" || !attempt.result) return [];
      const subjects: Partial<Record<SubjectKey, SubjectMetrics>> = {};
      attempt.result.subjectStats.forEach(subject => {
        const key = SUBJECT_KEYS.find(item => SUBJECT_LABELS[item] === subject.name);
        if (key) subjects[key] = {
          correct: subject.correct, wrong: subject.wrong, skipped: subject.skipped,
          marks: subject.marks, maxMarks: subject.maxMarks, accuracy: subject.accuracy, starred: subject.starred, review: subject.review,
        };
      });
      return [{
        id: attempt.id, name: attempt.testName || "NEET OMR Practice", date: attempt.createdAt,
        source: "Live OMR", marks: attempt.result.marks, maxMarks: attempt.result.maxMarks,
        accuracy: attempt.result.accuracy, subjects,
      }];
    });
    const imported: PerformanceTest[] = historical.flatMap(result => {
      if (!hasHistoricalScoreData(result)) return [];
      return [{
        id: result.resultId, name: result.test.name,
        date: result.test.date ? new Date(result.test.date + "T12:00:00").getTime() : result.importedAt,
        source: "Imported", marks: result.summary.marks, maxMarks: result.test.maxMarks,
        accuracy: result.summary.accuracy ?? accuracyFromCounts(result.summary.correct, result.summary.wrong),
        subjects: result.subjects,
      }];
    });
    return [...live, ...imported].sort((a, b) => a.date - b.date || a.id.localeCompare(b.id));
  }, [attempts, historical]);

  const visibleTests = useMemo(() => source === "all" ? tests : tests.filter(test =>
    source === "imported" ? test.source === "Imported" : test.source === "Live OMR"), [tests, source]);

  const stats = useMemo(() => {
    const accuracyValues = visibleTests.map(test => test.accuracy).filter((value): value is number => value !== null && Number.isFinite(value));
    const averageMax = visibleTests.length ? visibleTests.reduce((sum, test) => sum + test.maxMarks, 0) / visibleTests.length : 720;
    const subjects = SUBJECT_KEYS.map(key => {
      const rows = visibleTests.map(test => test.subjects[key]).filter((row): row is SubjectMetrics => Boolean(row));
      const sumKnown = (field: keyof SubjectMetrics) => {
        const values = rows.map(row => row[field]).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
        return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
      };
      const correct = sumKnown("correct"), wrong = sumKnown("wrong");
      const attempted = correct !== null && wrong !== null ? correct + wrong : null;
      const accuracyRows = rows.map(row => row.accuracy).filter((value): value is number => value !== null);
      const accuracy = correct !== null && wrong !== null && attempted! > 0
        ? correct / attempted! * 100
        : accuracyRows.length ? accuracyRows.reduce((sum, value) => sum + value, 0) / accuracyRows.length : null;
      return {
        key, name: SUBJECT_LABELS[key], tests: rows.length, correct, wrong,
        skipped: sumKnown("skipped"), marks: sumKnown("marks"), maxMarks: sumKnown("maxMarks"),
        accuracy, starred: sumKnown("starred"), review: sumKnown("review"),
      };
    });
    return {
      count: visibleTests.length,
      average: visibleTests.length ? visibleTests.reduce((sum, test) => sum + test.marks, 0) / visibleTests.length : null,
      averageMax,
      best: visibleTests.length ? Math.max(...visibleTests.map(test => test.marks)) : null,
      accuracy: accuracyValues.length ? accuracyValues.reduce((sum, value) => sum + value, 0) / accuracyValues.length : null,
      subjects,
    };
  }, [visibleTests]);

  const loadingAll = loading || historicalLoading;
  return <div className="wrap records-page performance-page">
    <p className="eyebrow">YOUR PROGRESS</p><h1>Overall performance</h1>
    <p className="muted">A combined view of evaluated OMR attempts and imported historical results.</p>
    <div className="performance-filter">
      <label htmlFor="performance-source">Show results</label>
      <select id="performance-source" value={source} onChange={event => setSource(event.target.value as PerformanceSource)}>
        <option value="all">All tests</option><option value="imported">Imported results</option><option value="live">New OMR tests</option>
      </select>
    </div>
    {error && <div className="records-notice">Live OMR history warning: {error}. Showing available local records.</div>}
    {historicalWarning && <div className="records-notice">Imported history warning: {historicalWarning}. Showing available local records.</div>}
    {loadingAll ? <div className="records-empty">Calculating your combined performance…</div> : <>
      <div className="records-stats">
        <article><small>Evaluated tests</small><strong>{stats.count}</strong></article>
        <article><small>Best score</small><strong>{stats.best === null ? "—" : stats.best.toFixed(1)}</strong><span className="performance-subvalue">{stats.best === null ? "" : "marks"}</span></article>
        <article><small>Average score</small><strong>{stats.average === null ? "—" : stats.average.toFixed(1) + " / " + stats.averageMax.toFixed(0)}</strong></article>
        <article><small>Average accuracy</small><strong>{stats.accuracy === null ? "—" : stats.accuracy.toFixed(1) + "%"}</strong></article>
      </div>
      {visibleTests.length > 0 ? <>
        <section className="performance-section">
          <div className="performance-section-heading"><h2>Score trend</h2><span>Chronological · score as % of each test's maximum</span></div>
          <div className="performance-trend" role="list" aria-label="Test score trend">
            {visibleTests.map(test => {
              const percentage = Math.max(0, Math.min(100, test.marks / test.maxMarks * 100));
              return <div className="performance-trend-item" role="listitem" key={test.source + "-" + test.id} title={test.name + ": " + test.marks + "/" + test.maxMarks}>
                <div className="performance-trend-value">{percentage.toFixed(0)}%</div>
                <div className="performance-trend-track"><i style={{ height: percentage + "%" }}/></div>
                <div className="performance-trend-date">{new Date(test.date).toLocaleDateString(undefined, { day: "2-digit", month: "short" })}</div>
                <div className="performance-trend-name">{test.name}</div>
                <span className={"performance-source-tag " + (test.source === "Imported" ? "imported" : "live")}>{test.source}</span>
              </div>;
            })}
          </div>
        </section>
        <section className="performance-section">
          <div className="performance-section-heading"><h2>Subject-wise performance</h2><span>Only available source values are included</span></div>
          <div className="performance-subject-grid">
            {stats.subjects.map(subject => <article key={subject.key}>
              <h3>{subject.name}</h3>
              <strong className="performance-subject-accuracy">{subject.accuracy === null ? "Unavailable" : subject.accuracy.toFixed(1) + "%"}</strong>
              <span className="muted">Accuracy</span>
              <div className="subject-track"><i style={{ width: Math.max(0, Math.min(100, subject.accuracy ?? 0)) + "%" }}/></div>
              <dl>
                <div><dt>Marks</dt><dd>{subject.marks === null ? "—" : subject.marks + (subject.maxMarks === null ? "" : " / " + subject.maxMarks)}</dd></div>
                <div><dt>Correct</dt><dd>{subject.correct ?? "—"}</dd></div>
                <div><dt>Wrong</dt><dd>{subject.wrong ?? "—"}</dd></div>
                <div><dt>Skipped</dt><dd>{subject.skipped ?? "—"}</dd></div>
                <div><dt>Starred</dt><dd>{subject.starred ?? "—"}</dd></div>
                <div><dt>Review</dt><dd>{subject.review ?? "—"}</dd></div>
              </dl>
              <small>{subject.tests} test(s) with subject data</small>
            </article>)}
          </div>
        </section>
        <section className="performance-section">
          <div className="performance-section-heading"><h2>Included tests</h2><span>{visibleTests.length} evaluated result(s)</span></div>
          <div className="performance-test-list">
            {[...visibleTests].reverse().map(test => <div key={test.source + "-" + test.id}>
              <div><strong>{test.name}</strong><small>{new Date(test.date).toLocaleDateString()} · {test.source}</small></div>
              <b>{test.marks} / {test.maxMarks}</b>
              <span>{test.accuracy === null ? "Accuracy unavailable" : test.accuracy.toFixed(1) + "% accuracy"}</span>
            </div>)}
          </div>
        </section>
      </> : <div className="records-empty"><p>No evaluated results are available in this filter yet. Imported summary results and completed OMR tests will appear here when they contain score data.</p><Link className="cta" to="/exam">Start a test →</Link></div>}
      <p className="performance-footnote">Imported summary-only results contribute only the summary and subject fields that exist. Question-level analytics are not inferred from missing data.</p>
    </>}
  </div>;
}
export function useDashboardStats(userId: string) {
  const { attempts, loading, error } = useStudentAttempts(userId);
  const evaluated = attempts.filter(row => row.stage === "result" && row.result);
  return {
    loading, error, total: attempts.length,
    best: evaluated.length ? Math.max(...evaluated.map(row => row.result!.marks)) : null,
    accuracy: evaluated.length ? evaluated.reduce((sum, row) => sum + row.result!.accuracy, 0) / evaluated.length : null,
  };
}
