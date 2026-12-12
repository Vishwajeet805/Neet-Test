import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { LocalAttempt } from "./types";
import { loadAttemptHistory } from "./persistence/history";
import { getPendingSyncAttempts } from "./persistence/attemptDb";
import { flushPendingSyncQueue } from "./persistence/syncQueue";
import { isCloudSyncConfigured } from "./persistence/cloudSync";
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

export function StudentPerformance({ userId }: { userId: string }) {
  const { attempts, loading, error } = useStudentAttempts(userId);
  const evaluated = useMemo(() => attempts.filter(row => row.stage === "result" && row.result), [attempts]);
  const stats = useMemo(() => {
    const results = evaluated.map(row => row.result!);
    const average = results.length ? results.reduce((sum, row) => sum + row.marks, 0) / results.length : 0;
    const best = results.length ? Math.max(...results.map(row => row.marks)) : 0;
    const accuracy = results.length ? results.reduce((sum, row) => sum + row.accuracy, 0) / results.length : 0;
    const subjects = ["Physics", "Chemistry", "Botany", "Zoology"].map(name => {
      const rows = results.flatMap(result => result.subjectStats.filter(subject => subject.name === name));
      const correct = rows.reduce((sum, row) => sum + row.correct, 0);
      const attempted = rows.reduce((sum, row) => sum + row.correct + row.wrong, 0);
      return { name, accuracy: attempted ? correct / attempted * 100 : 0, count: rows.length };
    });
    return { average, best, accuracy, subjects };
  }, [evaluated]);

  return <div className="wrap records-page">
    <p className="eyebrow">YOUR PROGRESS</p><h1>Performance</h1>
    <p className="muted">Progress is calculated from your evaluated attempts.</p>
    {error && <div className="records-notice">Cloud refresh warning: {error}</div>}
    {loading ? <div className="records-empty">Calculating progress…</div> : <>
      <div className="records-stats">
        <article><small>Evaluated tests</small><strong>{evaluated.length}</strong></article>
        <article><small>Best score</small><strong>{evaluated.length ? stats.best.toFixed(1) + " / 720" : "—"}</strong></article>
        <article><small>Average score</small><strong>{evaluated.length ? stats.average.toFixed(1) + " / 720" : "—"}</strong></article>
        <article><small>Average accuracy</small><strong>{evaluated.length ? stats.accuracy.toFixed(1) + "%" : "—"}</strong></article>
      </div>
      <section className="subject-performance"><h2>Subject accuracy</h2>{stats.subjects.map(subject => <div className="subject-bar" key={subject.name}>
        <div><b>{subject.name}</b><span>{subject.count ? subject.accuracy.toFixed(1) + "%" : "No result yet"}</span></div>
        <div className="subject-track"><i style={{ width: subject.accuracy + "%" }}/></div>
      </div>)}</section>
      {evaluated.length === 0 && <div className="records-empty"><p>Complete an OMR test and upload its answer key to unlock your performance summary.</p><Link className="cta" to="/exam">Start a test →</Link></div>}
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
