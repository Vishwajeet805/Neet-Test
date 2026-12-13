import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { OPTIONS, SUBJECTS, TEST_DURATION_SECONDS, TOTAL_QUESTIONS, type OptionValue, type ResultFilter } from "./constants";
import { parseAnswerKeyText } from "./answerKeyParser";
import { extractTextFromPdf } from "./pdf";
import { calculateResult } from "./scoring";
import { getAttemptById, getLatestAttempt, requestPersistentStorage, saveAttempt } from "./persistence/attemptDb";
import { flushPendingSyncQueue } from "./persistence/syncQueue";
import { acquireAttemptTabLock } from "./persistence/attemptLock";
import { isCloudSyncConfigured, restoreCloudAttempt, restoreLatestCloudAttempt } from "./persistence/cloudSync";
import type { LocalAttempt } from "./types";
import "./omr.css";
import "./test-name.css";

const emptyAnswers = (): Array<OptionValue | null> => Array(TOTAL_QUESTIONS).fill(null);
const answeredCount = (answers: Array<OptionValue | null>) => answers.filter(answer => answer !== null).length;
const formatDuration = (seconds: number) => [Math.floor(seconds / 3600), Math.floor(seconds % 3600 / 60), seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
function createAttempt(userId: string, testName: string): LocalAttempt {
  const now = Date.now();
  return {
    id: crypto.randomUUID(), userId, testName, stage: "home", createdAt: now, updatedAt: now,
    answers: emptyAnswers(), keyAnswers: emptyAnswers(), starred: [], review: [],
    marking: { correct: 4, wrong: -1, unattempted: 0 }, timerPaused: true,
    remainingSeconds: TEST_DURATION_SECONDS, deadlineAt: null, answerKeyFile: null,
    extractedText: "", extractionMessage: "", result: null,
  };
}
export function OMRExam({ userId }: { userId: string }) {
  const [searchParams] = useSearchParams();
  const requestedAttemptId = searchParams.get("attemptId");
  const [attempt, setAttempt] = useState<LocalAttempt | null>(null);
  const [newTestName, setNewTestName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<"saving" | "saved" | "error">("saved");
  const [cloudStatus, setCloudStatus] = useState<"disabled" | "waiting" | "syncing" | "synced" | "offline" | "error">("disabled");
  const [locallySavedAttempt, setLocallySavedAttempt] = useState<LocalAttempt | null>(null);
  const [networkOnline, setNetworkOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [cloudRetry, setCloudRetry] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === "light" ? "light" : "dark");
  const [now, setNow] = useState(Date.now());
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [keyTextVisible, setKeyTextVisible] = useState(false);

  const [tabLock, setTabLock] = useState<"checking" | "held" | "blocked" | "unsupported">("checking");

  useEffect(() => {
    let active = true;
    let releaseLock: (() => void) | null = null;
    acquireAttemptTabLock(userId).then(result => {
      if (!active) { result.release(); return; }
      if (!result.supported) {
        setTabLock("unsupported");
        setError("This browser does not support safe single-tab editing. Please use an up-to-date Chrome, Edge, Firefox, or Safari browser.");
        setLoading(false);
        return;
      }
      if (!result.acquired) {
        setTabLock("blocked");
        setError("This account already has the OMR workspace open in another tab. Switch to that tab or close it before continuing.");
        setLoading(false);
        return;
      }
      releaseLock = result.release;
      setTabLock("held");
      Promise.allSettled([
        requestedAttemptId ? getAttemptById(userId, requestedAttemptId) : getLatestAttempt(userId),
        isCloudSyncConfigured() && navigator.onLine
          ? (requestedAttemptId ? restoreCloudAttempt(userId, requestedAttemptId) : restoreLatestCloudAttempt(userId))
          : Promise.resolve(null),
      ]).then(async ([localResult, cloudResult]) => {
        if (!active) return;
        const local = localResult.status === "fulfilled" ? localResult.value : null;
        const cloud = cloudResult.status === "fulfilled" ? cloudResult.value : null;
        if (localResult.status === "rejected") {
          setError(localResult.reason instanceof Error ? localResult.reason.message : "Could not restore local attempt.");
        }
        if (cloudResult.status === "rejected") {
          setError(cloudResult.reason instanceof Error ? `Cloud restore unavailable: ${cloudResult.reason.message}` : "Cloud restore unavailable; local recovery will continue.");
        }
        const newest = [local, cloud].filter((value): value is LocalAttempt => value !== null)
          .sort((left, right) => right.updatedAt - left.updatedAt)[0] ?? null;
        if (requestedAttemptId && !newest) {
          setError("This selected attempt is not available in local storage or your cloud account. Check your connection and try again.");
        }
        if (newest && requestedAttemptId) {
          try { await saveAttempt(newest); }
          catch (reason) {
            setError(reason instanceof Error ? `Selected attempt could not be saved locally: ${reason.message}` : "Selected attempt could not be saved locally.");
            return;
          }
        }
        setAttempt(newest);
      }).finally(() => { if (active) setLoading(false); });
    }).catch(reason => {
      if (active) {
        setError(reason instanceof Error ? reason.message : "Could not acquire the OMR workspace lock.");
        setLoading(false);
      }
    });
    requestPersistentStorage().catch(() => false);
    return () => { active = false; releaseLock?.(); };
  }, [userId, requestedAttemptId]);

  const updateAttempt = useCallback((change: (current: LocalAttempt) => LocalAttempt) => {
    setAttempt(current => current ? { ...change(current), updatedAt: Date.now() } : current);
  }, []);

  useEffect(() => {
    if (loading || tabLock !== "held" || !attempt) return;
    let active = true;
    setSaveStatus("saving");
    saveAttempt(attempt)
      .then(() => { if (active) { setSaveStatus("saved"); setLocallySavedAttempt(attempt); } })
      .catch(reason => {
        if (active) {
          setSaveStatus("error");
          setError(reason instanceof Error ? reason.message : "Local save failed. Do not close this tab until it is resolved.");
        }
      });
    return () => { active = false; };
  }, [attempt, loading, tabLock]);

  useEffect(() => {
    if (loading || tabLock !== "held" || !locallySavedAttempt) return;
    if (!isCloudSyncConfigured()) {
      setCloudStatus("disabled");
      return;
    }
    if (!networkOnline) {
      setCloudStatus("offline");
      return;
    }
    let active = true;
    setCloudStatus("syncing");
    flushPendingSyncQueue(userId)
      .then(result => {
        if (!active) return;
        if (result.error) {
          setCloudStatus(navigator.onLine ? "error" : "offline");
          setError(`Cloud backup pending: ${result.error}. ${result.remaining} snapshot(s) remain queued locally.`);
        } else {
          setCloudStatus(result.remaining === 0 ? "synced" : "waiting");
        }
      })
      .catch(reason => {
        if (active) {
          setCloudStatus(navigator.onLine ? "error" : "offline");
          setError(reason instanceof Error ? `Cloud backup pending: ${reason.message}` : "Cloud backup failed. Your local attempt remains saved.");
        }
      });
    return () => { active = false; };
  }, [locallySavedAttempt, loading, tabLock, networkOnline, cloudRetry, userId]);

  useEffect(() => {
    const handleOnline = () => { setNetworkOnline(true); setCloudRetry(value => value + 1); };
    const handleOffline = () => { setNetworkOnline(false); setCloudStatus("offline"); };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!attempt || attempt.stage !== "answering" || attempt.timerPaused || !attempt.deadlineAt) return;
    const tick = () => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (timestamp >= attempt.deadlineAt!) {
        updateAttempt(current => ({
          ...current, stage: "key_review", timerPaused: true, remainingSeconds: 0, deadlineAt: null,
        }));
      }
    };
    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [attempt?.id, attempt?.stage, attempt?.timerPaused, attempt?.deadlineAt, updateAttempt]);

  useEffect(() => { const syncResolvedTheme = (event: Event) => { const next = (event as CustomEvent<"light" | "dark">).detail; if (next === "light" || next === "dark") setTheme(next); }; window.addEventListener("neet-theme-resolved", syncResolvedTheme); return () => window.removeEventListener("neet-theme-resolved", syncResolvedTheme); }, []);
  const toggleTheme = () => { const next = theme === "dark" ? "light" : "dark"; setTheme(next); document.documentElement.dataset.theme = next; window.dispatchEvent(new CustomEvent("neet-theme-change", { detail: next })); };

  const remaining = useMemo(() => {
    if (!attempt) return TEST_DURATION_SECONDS;
    if (attempt.timerPaused || !attempt.deadlineAt) return attempt.remainingSeconds;
    return Math.max(0, Math.ceil((attempt.deadlineAt - now) / 1000));
  }, [attempt, now]);
  const attempted = attempt ? answeredCount(attempt.answers) : 0;
  const canEditResponses = !!attempt && attempt.stage === "answering" && !attempt.timerPaused && remaining > 0;
  const missingKeyCount = attempt ? attempt.keyAnswers.filter(answer => answer === null).length : TOTAL_QUESTIONS;

  const startNewAttempt = (requestedName: string) => {
    const testName = requestedName.trim();
    if (!testName) { setError("Enter a test name before starting."); return; }
    if (testName.length > 100) { setError("Test name must be 100 characters or fewer."); return; }
    const next = createAttempt(userId, testName);
    next.stage = "answering";
    next.timerPaused = false;
    next.deadlineAt = Date.now() + TEST_DURATION_SECONDS * 1000;
    setAttempt(next);
    setNow(Date.now());
    setError("");
  };
  const chooseAnswer = (question: number, option: OptionValue, isKey = false) => updateAttempt(current => {
    if (isKey ? current.stage !== "key_review" : current.stage !== "answering" || current.timerPaused || !current.deadlineAt || current.deadlineAt <= Date.now()) return current;
    const values = [...(isKey ? current.keyAnswers : current.answers)];
    values[question - 1] = values[question - 1] === option ? null : option;
    return isKey ? { ...current, keyAnswers: values } : { ...current, answers: values };
  });
  const toggleMarker = (question: number, marker: "starred" | "review") => updateAttempt(current => {
    const values = new Set(current[marker]);
    if (values.has(question)) values.delete(question); else values.add(question);
    return { ...current, [marker]: [...values].sort((a, b) => a - b) };
  });
  const clearAnswers = () => {
    if (!attempt || !canEditResponses || !window.confirm("Clear all marked responses? This cannot be undone.")) return;
    updateAttempt(current => ({ ...current, answers: emptyAnswers(), starred: [], review: [] }));
  };
  const pauseTimer = () => {
    if (!attempt || attempt.timerPaused) return;
    if (!window.confirm("Pause the test? The countdown will stop until you resume.")) return;
    updateAttempt(current => ({
      ...current, timerPaused: true,
      remainingSeconds: Math.max(0, Math.ceil(((current.deadlineAt ?? Date.now()) - Date.now()) / 1000)),
      deadlineAt: null,
    }));
  };
  const resumeTimer = () => updateAttempt(current => ({
    ...current, timerPaused: false, deadlineAt: Date.now() + current.remainingSeconds * 1000,
  }));
  const submitResponses = () => {
    if (!attempt || !canEditResponses) return;
    if (window.confirm(`Submit responses? Attempted: ${attempted}; unattempted: ${TOTAL_QUESTIONS - attempted}. Submitted responses will be locked.`)) {
      updateAttempt(current => current.stage !== "answering" || current.timerPaused
        ? current
        : { ...current, stage: "key_review", timerPaused: true, deadlineAt: null, remainingSeconds: remaining });
    }
  };
  const uploadAnswerKey = async (file?: File) => {
    if (!file || !attempt || attempt.stage !== "key_review") return;
    setBusy(true);
    setError("");
    try {
      const extractedText = await extractTextFromPdf(file);
      const parsed = parseAnswerKeyText(extractedText);
      updateAttempt(current => ({
        ...current, extractedText, keyAnswers: parsed.answers,
        answerKeyFile: { name: file.name, size: file.size, blob: file },
        extractionMessage: `Detected ${parsed.detectedCount} of 180 answers. Review all entries and correct missing or inaccurate answers.`,
      }));
      setKeyTextVisible(true);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "PDF text extraction failed.";
      updateAttempt(current => ({
        ...current, keyAnswers: emptyAnswers(),
        answerKeyFile: { name: file.name, size: file.size, blob: file },
        extractionMessage: `${message} You can enter the complete answer key manually below.`,
      }));
    } finally { setBusy(false); }
  };
  const calculate = () => {
    if (!attempt || attempt.stage !== "key_review") return;
    if (missingKeyCount > 0 && !window.confirm(`${missingKeyCount} answer-key entries are blank. Attempted responses with a blank key are scored as wrong, matching the original application. Continue?`)) return;
    updateAttempt(current => ({
      ...current, stage: "result", timerPaused: true, deadlineAt: null,
      result: calculateResult(current.answers, current.keyAnswers, current.starred, current.review, current.marking),
    }));
  };
  const startAnother = () => {
    if (window.confirm("Start a new attempt? Your previous attempt will remain stored in this browser.")) {
      setNewTestName(""); setAttempt(null); setError("");
    }
  };
  const printResult = () => {
    const previousTitle = document.title;
    const safeName = (attempt?.testName || "NEET.mock OMR Practice").normalize("NFKC")
      .replace(/[\\/:*?\"<>|]+/g, "-").replace(/[. ]+$/g, "").trim().slice(0, 100);
    const restoreTitle = () => { document.title = previousTitle; };
    document.title = safeName || "NEET.mock OMR Practice";
    window.addEventListener("afterprint", restoreTitle, { once: true });
    window.print();
  };

  if (loading || tabLock === "checking") return <div className="omr-loading">Securing this OMR workspace and restoring your saved attempt…</div>;
  if (tabLock !== "held") return <section className="omr-app" data-theme={theme}><main className="omr-container"><section className="omr-panel omr-start"><span className="omr-eyebrow">LOCAL ATTEMPT PROTECTION</span><h1>OMR workspace unavailable</h1><div className="omr-alert error">{error || "Could not secure this OMR workspace."}</div><p>Only one tab per signed-in account can edit local attempts at a time. This prevents two tabs from overwriting each other's autosaved answers.</p><button className="omr-btn primary full" onClick={() => window.location.reload()}>Try again</button></section></main></section>;
  if (!attempt || attempt.stage === "home") {
    return <section className="omr-app" data-theme={theme}>
      <header className="omr-topbar"><div className="omr-brand-lockup"><img src="/neet-mock-mark.svg" alt=""/><div><strong>NEET<span>.mock</span></strong><small>OMR practice workspace</small></div></div><button className="omr-btn ghost" type="button" onClick={toggleTheme} aria-label="Toggle light and dark appearance">☼ / ☾ Appearance</button></header>
      <main className="omr-container"><section className="omr-panel omr-start">
        <span className="omr-eyebrow">PHYSICAL PAPER · DIGITAL OMR</span><h1>NEET OMR Answer Sheet</h1>
        <div className="omr-stat-grid"><div><b>180</b><span>Questions</span></div><div><b>180</b><span>Minutes</span></div><div><b>720</b><span>Maximum marks</span></div></div>
        <p>Use your own physical question paper. Mark your responses here, then upload the answer-key PDF for this attempt.</p>
        {error && <div className="omr-alert error">{error}</div>}
        <div className="omr-alert">Your attempt is saved on this device first, then backed up to your account when Supabase is configured and online. Local browser data can still be lost if site data is cleared before cloud sync completes.</div>
        <label className="omr-test-name-field">Test name<input type="text" value={newTestName} maxLength={100} placeholder="e.g. NEET Mock Test 01" onChange={event => setNewTestName(event.target.value)} onKeyDown={event => { if (event.key === "Enter") startNewAttempt(newTestName); }} /></label>
        <button className="omr-btn primary full" onClick={() => startNewAttempt(newTestName)} disabled={!newTestName.trim()}>Start test</button>
      </section></main>
    </section>;
  }

  const result = attempt.result;
  return <section className="omr-app" data-theme={theme}>
    <header className="omr-topbar">
      <div className="omr-brand-lockup"><img src="/neet-mock-mark.svg" alt=""/><div><strong>NEET<span>.mock</span></strong><small>OMR examination workspace</small></div></div>
      <div className="omr-meta">
        {attempt.stage === "answering" && <><span>{attempted}/180 attempted</span><b className={remaining <= 300 ? "critical" : ""}>{formatDuration(remaining)}</b><button className="omr-btn ghost small" onClick={attempt.timerPaused ? resumeTimer : pauseTimer}>{attempt.timerPaused ? "Resume" : "Pause"}</button></>}
        <span className={saveStatus === "saved" ? "saved" : saveStatus === "error" ? "save-error" : ""}>{saveStatus === "saved" ? "Saved on this device" : saveStatus === "saving" ? "Saving…" : "Save failed"} · {cloudStatus === "disabled" ? "Cloud not configured" : cloudStatus === "syncing" ? "Cloud syncing…" : cloudStatus === "synced" ? "Cloud backed up" : cloudStatus === "offline" ? "Cloud waiting for internet" : cloudStatus === "error" ? "Cloud backup pending" : "Cloud waiting"}</span>
        <button className="omr-btn ghost small" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>☼ / ☾</button>
      </div>
    </header>
    <nav className="omr-steps"><span className={attempt.stage === "answering" ? "active" : ""}>1. OMR</span><span className={attempt.stage === "key_review" ? "active" : ""}>2. Answer key</span><span className={attempt.stage === "result" ? "active" : ""}>3. Result</span></nav>
    <main className="omr-container">
      {error && <div className="omr-alert error">{error}</div>}
      {attempt.stage === "answering" && <>
        <div className="omr-intro"><div><span className="omr-eyebrow">YOUR PHYSICAL PAPER · YOUR RESPONSES</span><h1>Mark your answers</h1><p>Select an option; select it again to clear. Use ★ and ⚑ to flag questions.</p></div><div className="omr-actions"><button className="omr-btn ghost" onClick={clearAnswers} disabled={!canEditResponses}>Clear all</button><button className="omr-btn primary" onClick={submitResponses}>Submit responses →</button></div></div>
        {attempt.timerPaused && <div className="omr-alert">Test paused. Resume the timer when you are ready.</div>}
        <div className="omr-progress"><span>{attempted} / 180 attempted</span><div><i style={{ width: `${attempted / TOTAL_QUESTIONS * 100}%` }}/></div></div>
        {SUBJECTS.map(subject => <section className="omr-subject" key={subject.name}>
          <div className="omr-subject-title"><h2>{subject.name}</h2><small>Questions {subject.from}–{subject.to}</small></div>
          <div className="omr-grid">{Array.from({ length: subject.to - subject.from + 1 }, (_, index) => subject.from + index).map(question =>
            <div className="omr-row" key={question}><span className="omr-q">Q{question}</span>
              <div className="omr-options">{OPTIONS.map(option => <button type="button" key={option} aria-label={`Question ${question}, option ${option}`} aria-pressed={attempt.answers[question - 1] === option} className={attempt.answers[question - 1] === option ? "bubble selected" : "bubble"} disabled={!canEditResponses} onClick={() => chooseAnswer(question, option)}>{option}</button>)}</div>
              <div className="omr-markers"><button type="button" aria-label={`Star question ${question}`} aria-pressed={attempt.starred.includes(question)} className={attempt.starred.includes(question) ? "marker star on" : "marker star"} onClick={() => toggleMarker(question, "starred")}>★</button><button type="button" aria-label={`Mark question ${question} for review`} aria-pressed={attempt.review.includes(question)} className={attempt.review.includes(question) ? "marker review on" : "marker review"} onClick={() => toggleMarker(question, "review")}>⚑</button></div>
            </div>)}</div>
        </section>)}
        <div className="omr-bottom"><span>{attempted} attempted · {TOTAL_QUESTIONS - attempted} unattempted</span><button className="omr-btn primary" onClick={submitResponses}>Submit responses →</button></div>
      </>}
      {attempt.stage === "key_review" && <>
        <section className="omr-panel"><span className="omr-eyebrow">STEP 2 · YOUR ANSWER KEY</span><h1>Upload answer-key PDF</h1><p>Upload the answer key for the same physical paper. The extracted entries are only suggestions—review and correct them before calculating.</p>
          <label className="omr-drop"><b>{attempt.answerKeyFile?.name ?? "Choose answer-key PDF"}</b><small>{busy ? "Reading PDF…" : "PDF only · maximum 20 MB"}</small><input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => { void uploadAnswerKey(event.target.files?.[0]); event.currentTarget.value = ""; }}/></label>
          {attempt.extractionMessage && <div className="omr-alert">{attempt.extractionMessage}</div>}
          {attempt.extractedText && <><button className="omr-btn ghost small" onClick={() => setKeyTextVisible(value => !value)}>{keyTextVisible ? "Hide extracted text" : "View extracted text"}</button>{keyTextVisible && <textarea className="omr-raw-text" readOnly value={attempt.extractedText}/>}</>}
          {!attempt.answerKeyFile && <div className="omr-alert">If your PDF is scanned or text extraction fails, enter every answer manually in the grid below.</div>}
        </section>
        <section className="omr-panel"><div className="omr-panel-heading"><h2>Review answer key</h2><span>{TOTAL_QUESTIONS - missingKeyCount}/180 detected · {missingKeyCount} blank</span></div>
          {SUBJECTS.map(subject => <section className="omr-key-subject" key={subject.name}><h3>{subject.name}</h3><div className="omr-grid">{Array.from({ length: subject.to - subject.from + 1 }, (_, index) => subject.from + index).map(question =>
            <div className={attempt.keyAnswers[question - 1] === null ? "omr-row missing" : "omr-row"} key={question}><span className="omr-q">Q{question}</span><div className="omr-options">{OPTIONS.map(option => <button type="button" key={option} aria-label={`Answer key question ${question}, option ${option}`} aria-pressed={attempt.keyAnswers[question - 1] === option} className={attempt.keyAnswers[question - 1] === option ? "bubble key-selected" : "bubble"} onClick={() => chooseAnswer(question, option, true)}>{option}</button>)}</div></div>)}</div></section>)}
        </section>
        <section className="omr-panel"><h2>Marking scheme</h2><div className="omr-marking">{(["correct", "wrong", "unattempted"] as const).map(key => <label key={key}>{key} marks<input type="number" step="0.25" value={attempt.marking[key]} onChange={event => updateAttempt(current => ({ ...current, marking: { ...current.marking, [key]: event.target.value === "" ? 0 : Number(event.target.value) } }))}/></label>)}</div>
          <div className="omr-bottom"><span>Submitted responses are locked and cannot be changed.</span><button className="omr-btn primary" onClick={calculate}>Calculate result</button></div>
        </section>
      </>}
      {attempt.stage === "result" && result && <>
        <section className="omr-panel omr-result-overview"><span className="omr-eyebrow">ATTEMPT EVALUATED</span><h1>{attempt.testName || "NEET.mock OMR Practice"}</h1><p className="omr-result-subtitle">Your result · {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(attempt.createdAt))}</p>
          <div className="omr-result-grid"><article className="score"><small>Score</small><b>{result.marks} / {result.maxMarks}</b></article>
            {[["Correct", result.correct], ["Wrong", result.wrong], ["Unattempted", result.skipped], ["Accuracy", `${result.accuracy.toFixed(2)}%`], ["Attempted", result.attempted], ["Starred", result.starredCount], ["Review", result.reviewCount]].map(([label, value]) => <article className={`metric metric-${String(label).toLowerCase()}`} key={label}><small>{label}</small><b>{value}</b></article>)}
          </div><div className="omr-bottom"><span>Saved on this device · cloud backup status shown above</span><button className="omr-btn primary" onClick={printResult}>Print / Save result PDF</button></div>
        </section>
        <section className="omr-panel"><h2>Subject-wise analysis</h2><div className="omr-subject-results">{result.subjectStats.map(subject => <article className={`subject-card subject-${subject.name.toLowerCase()}`} key={subject.name}><h3>{subject.name} <small>Q{subject.from}–{subject.to}</small></h3><p>Correct {subject.correct} · Wrong {subject.wrong} · Blank {subject.skipped}</p><p>Marks {subject.marks} / {subject.maxMarks}</p><p>Accuracy {subject.accuracy.toFixed(2)}%</p><p>Star {subject.starred} · Review {subject.review}</p></article>)}</div></section>
        <section className="omr-panel"><div className="omr-panel-heading"><h2>Question-wise analysis</h2><select value={filter} onChange={event => setFilter(event.target.value as ResultFilter)}><option value="all">All questions</option><option value="correct">Correct</option><option value="wrong">Wrong</option><option value="skipped">Unattempted</option><option value="starred">Starred</option><option value="review">Review</option></select></div>
          <div className="omr-table-wrap"><table><thead><tr><th>Question</th><th>Your answer</th><th>Correct answer</th><th>Status</th><th>★</th><th>⚑</th></tr></thead><tbody>{result.perQuestion.filter(row => filter === "all" || (filter === "starred" ? row.starred : filter === "review" ? row.review : row.status === filter)).map(row => <tr key={row.question}><td>{row.question}</td><td>{row.userAnswer ?? "—"}</td><td>{row.correctAnswer ?? "—"}</td><td className={row.status}>{row.status}</td><td>{row.starred ? "★" : "—"}</td><td>{row.review ? "⚑" : "—"}</td></tr>)}</tbody></table></div>
        </section>
        <div className="omr-bottom"><span>This completed attempt remains stored on this device and is backed up when cloud sync succeeds.</span><button className="omr-btn primary" onClick={startAnother}>Start new test</button></div>
      </>}
    </main>
  </section>;
}
