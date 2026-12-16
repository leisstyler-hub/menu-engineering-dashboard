import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Clock3, FileText, Gauge, Medal, RotateCcw, ShieldAlert, Sparkles, Trophy, Upload, X } from "lucide-react";
import { acceptedFileInput, validateProtectThePlateFile } from "./protectThePlateValidation.js";
import { PROTECT_THE_PLATE_EMAIL_TOTAL_BYTES } from "../../../config/protectThePlate.js";
import SafetyChampionQueue from "./SafetyChampionQueue.jsx";
import "./protectThePlate.css";

async function json(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok !== true) throw Object.assign(new Error(payload.message || "Protect The Plate could not complete the request."), { status: response.status });
  return payload;
}

async function attachmentPayload(slot, file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return { slot, name: file.name, type: file.type, base64: btoa(binary) };
}

function post(body) {
  return fetch("/api/protect-the-plate", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(json);
}

function elapsedLabel(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  return `${minutes}:${(seconds % 60).toString().padStart(2, "0")}`;
}

export default function ProtectThePlate({ onBackToDraftApps, championMode = false }) {
  const bootstrapUrl = "/api/protect-the-plate?action=bootstrap" + (championMode ? "&mode=champion" : "");
  const [data, setData] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState("");
  const [busyType, setBusyType] = useState("");
  const [sortBy, setSortBy] = useState("overallScore");
  const [now, setNow] = useState(Date.now());
  const [submitted, setSubmitted] = useState(null);
  const [showThanks, setShowThanks] = useState(false);
  const [playerIntroOnly, setPlayerIntroOnly] = useState(false);
  const previewUrls = useRef(new Map());
  const pendingFiles = useRef(new Map());
  const [playerName, setPlayerName] = useState("");
  const [unitName, setUnitName] = useState("");
  const focusMission = useRef(false);
  const missionTitle = useRef(null);
  const introTitle = useRef(null);
  const focusQueue = useRef(false);
  const attemptedReset = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const bootstrap = await json(await fetch(bootstrapUrl, { credentials: "same-origin" }));
        if (cancelled) return;
        const attempt = bootstrap.attempt;
        if (!cancelled) {
          setData({ ...bootstrap, attempt });
          setDocuments(attempt.documents || []);
          if (attempt.submission?.reviewAccepted) setSubmitted({ submission: attempt.submission, grading: { gradingStatus: attempt.submission.grading_status } });
        }
      } catch (caught) { if (!cancelled) setError(caught.message); }
    })();
    return () => {
      cancelled = true;
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
      pendingFiles.current.clear();
    };
  }, [bootstrapUrl]);

  const attempt = data?.attempt?.submission;
  const started = Boolean(attempt?.started_at && ((attempt.playerName && attempt.unitName) || attempt.submitted_at));
  useEffect(() => {
    if (!started || attempt?.submitted_at || submitted) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [started, attempt, submitted]);
  useEffect(() => {
    if (started && focusMission.current) {
      focusMission.current = false;
      missionTitle.current?.focus();
    }
  }, [started, submitted]);

  useEffect(() => {
    if (playerIntroOnly && !showThanks) introTitle.current?.focus();
    if (!playerIntroOnly && focusQueue.current) {
      focusQueue.current = false;
      document.getElementById("ptp-queue-title")?.focus();
    }
  }, [playerIntroOnly, showThanks]);

  const challenge = data?.challenge;
  const uploaded = useMemo(() => new Map(documents.map((document) => [document.document_type, document])), [documents]);
  const requiredComplete = challenge ? challenge.requiredDocuments.filter((document) => uploaded.has(document.type)).length : 0;
  const elapsedSeconds = attempt?.elapsed_seconds ?? (started ? Math.max(0, Math.floor((now - Date.parse(attempt.started_at)) / 1000)) : 0);
  const leaderboard = useMemo(() => [...(data?.leaderboard?.entries || [])].sort((a, b) => Number(b[sortBy]) - Number(a[sortBy])), [data, sortBy]);

  const startChallenge = async (event) => {
    event.preventDefault();
    const name = playerName.trim(), unit = unitName.trim();
    if (!data?.ready || championMode || (started && !submitted) || busyType || !name || !unit) return;
    setBusyType("start"); setError("");
    try {
      const payload = await post({ action: "start", playerName: name, unitName: unit, ...(submitted ? { previousSubmissionId: submitted.submission.id } : {}) });
      focusMission.current = true;
      setNow(Date.now());
      applyOutcome(payload);
      setPlayerIntroOnly(false);
      setPlayerName(""); setUnitName("");
    } catch (caught) { setError(caught.message); }
    finally { setBusyType(""); }
  };

  const uploadFile = (slot, file) => {
    if (!data?.ready || !started || busyType || submitted) return;
    const validation = validateProtectThePlateFile(file);
    if (!validation.ok) { setError(validation.message); return; }
    const total = [...pendingFiles.current].filter(([key]) => key !== slot).reduce((sum, [, item]) => sum + item.size, file.size);
    if (total > PROTECT_THE_PLATE_EMAIL_TOTAL_BYTES) { setError("Keep all forms under 3 MiB combined in this preview."); return; }
    setError("");
    const old = previewUrls.current.get(slot);
    if (old) URL.revokeObjectURL(old);
    previewUrls.current.set(slot, URL.createObjectURL(file));
    pendingFiles.current.set(slot, file);
    setDocuments((current) => current.filter((item) => item.document_type !== slot).concat({ document_type: slot, original_filename: file.name, size_bytes: file.size }));
  };

  const removeDocument = (slot) => {
    if (busyType || submitted) return;
    const url = previewUrls.current.get(slot);
    if (url) URL.revokeObjectURL(url);
    previewUrls.current.delete(slot);
    pendingFiles.current.delete(slot);
    setDocuments((current) => current.filter((item) => item.document_type !== slot));
  };

  const applyOutcome = (payload) => {
    const active = Object.hasOwn(payload, "activeSubmission") ? payload.activeSubmission : payload.submission;
    setData((current) => ({ ...current, attempt: { submission: active, documents: [] },
      champion: payload.champion, leaderboard: payload.leaderboard, resetAvailable: payload.resetAvailable }));
    setSubmitted(active?.reviewAccepted ? { submission: active } : null);
  };

  const refreshPreview = async () => {
    const current = await fetch(bootstrapUrl, { credentials: "same-origin" }).then(json);
    setData(current);
    if (current.attempt.submission?.reviewAccepted) setSubmitted({ submission: current.attempt.submission });
  };

  const submit = async () => {
    if (!data?.ready || !started || busyType || submitted) return;
    setBusyType("submit"); setError("");
    try {
      const files = await Promise.all([...pendingFiles.current].map(([slot, file]) => attachmentPayload(slot, file)));
      const payload = await post({ action: "submit", submissionId: data.attempt.submission.id, files });
      applyOutcome(payload);
      if (payload.submission?.reviewAccepted) {
        setPlayerIntroOnly(true);
        setShowThanks(true);
      }
      pendingFiles.current.clear();
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrls.current.clear();
      setDocuments([]);
    } catch (caught) { setError(caught.message); }
    finally { setBusyType(""); }
  };

  const result = submitted?.submission;
  const returnToIntro = React.useCallback(() => setShowThanks(false), []);
  const grade = async (entry, scores) => {
    if (!data?.ready || busyType || !entry.reviewAccepted || entry.resultsAccepted) return;
    setBusyType("grade"); setError("");
    try {
      const payload = await post({ action: "grade", mode: "champion", submissionId: entry.id, ...scores });
      applyOutcome(payload);
    } catch (caught) {
      setError(caught.message);
      try { await refreshPreview(); } catch { /* Keep the visible send error. */ }
    } finally { setBusyType(""); }
  };

  const resetTestOne = async () => {
    if (!data?.resetAvailable || !attempt?.id || busyType) return;
    setBusyType("reset"); setError("");
    try {
      const payload = await post({ action: "resetAlexTestOne", submissionId: attempt.id });
      applyOutcome(payload);
      setPlayerIntroOnly(false); setShowThanks(false);
      setPlayerName(""); setUnitName(""); setDocuments([]);
      setNow(Date.now());
    } catch (caught) { setError(caught.message); }
    finally { setBusyType(""); }
  };

  useEffect(() => {
    if (championMode || !data?.ready || !data.resetAvailable || !attempt?.id || busyType || attemptedReset.current === attempt.id) return;
    attemptedReset.current = attempt.id;
    resetTestOne();
  }, [championMode, data, attempt, busyType]);

  if (error && !data) return <AccessFailure onBack={onBackToDraftApps} message={error} />;
  if (!data) return <div className="ptp-shell"><p className="ptp-loading">Loading protected challenge…</p></div>;

  if (showThanks) return <SubmissionThanks onContinue={returnToIntro} />;
  const showIntro = !championMode && (!started || playerIntroOnly || (submitted && !data.champion));

  return (
    <main className="ptp-shell">
      <div className="ptp-wrap">
        <div className="ptp-topline"><button type="button" onClick={onBackToDraftApps} className="ptp-back"><ArrowLeft size={17} /> Draft Apps</button><span className="ptp-preview-badge">Authorized preview · feature disabled for operators</span></div>
        {error && <p className="ptp-alert" role="alert">{error}</p>}
        {data.tester && <p className="ptp-fictional">{championMode ? <a href="/?tool=protectThePlate">Open Player Preview</a> : "Player Preview"}</p>}
        {championMode && !data.champion && <p role="status">Champion Preview is not assigned to this account.</p>}
        {data.champion && !playerIntroOnly && <SafetyChampionQueue champion={data.champion} ready={data.ready} busy={Boolean(busyType)} onGrade={grade} />}
        {showIntro && <ChallengeStart challenge={challenge} ready={data.ready} tester={data.tester} introTitle={introTitle}
          completed={Boolean(submitted)} onOpenQueue={data.champion ? () => { focusQueue.current = true; setPlayerIntroOnly(false); } : undefined}
          playerName={playerName} setPlayerName={setPlayerName} unitName={unitName} setUnitName={setUnitName}
          busy={busyType === "start"} onStart={startChallenge} />}
        {data.resetAvailable && !championMode && <section className="ptp-results" aria-label="Reset Alex test 1"><p>Remove Alex test 1 and its uploaded evidence, then return to a clean Player Preview.</p><button type="button" className="ptp-submit" disabled={Boolean(busyType)} onClick={resetTestOne}>{busyType === "reset" ? "Resetting..." : "Delete Alex test 1 and reset"}</button></section>}
        {!championMode && started && !submitted && <>
        <section className="ptp-mission">
          <div><p className="ptp-kicker">MISSION 01 · {challenge.difficulty}</p><h2 ref={missionTitle} tabIndex={-1}>{challenge.title}</h2><p className="ptp-objective"><ShieldAlert size={20} /> <strong>Objective:</strong> {challenge.objective}</p></div>
          <div className="ptp-timer" hidden aria-hidden="true" style={{ display: "none" }} data-elapsed-seconds={submitted?.submission?.elapsed_seconds ?? elapsedSeconds}><Clock3 size={20} /><span><small>ELAPSED</small>{elapsedLabel(submitted?.submission?.elapsed_seconds ?? elapsedSeconds)}</span></div>
          <div className="ptp-narrative">{challenge.scenario.split("\n\n").map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
          <div className="ptp-reference"><Gauge size={19} /><span><strong>{challenge.safetyReference.fahrenheit}°F ({challenge.safetyReference.celsius}°C)</strong> educational chicken final-temperature reference. {challenge.safetyReference.caveat}</span></div>
          <p className="ptp-evidence-note">Evaluate what the records support. Missing, incomplete, or contradictory records are not proof that handling was safe.</p>
        </section>

        <DocumentSection documents={challenge.requiredDocuments} requirement="required" uploaded={uploaded} busyType={busyType} disabled={!data.ready || Boolean(submitted) || Boolean(busyType)} onUpload={uploadFile} onRemove={removeDocument} previewUrls={previewUrls.current} />
        <DocumentSection documents={challenge.suggestedDocuments} requirement="suggested" uploaded={uploaded} busyType={busyType} disabled={!data.ready || Boolean(submitted) || Boolean(busyType)} onUpload={uploadFile} onRemove={removeDocument} previewUrls={previewUrls.current} />

        <section className="ptp-submit-panel">
          {!data.ready && <p>{data.tester ? "The Smartsheet connection is unavailable. No forms can be sent or stored." : "Sending and scoring are disabled for this demo account."}</p>}
          {data.ready && !submitted && <p>Original forms are saved only on the separate Smartsheet preview sheet and included in the review email. 3 MiB total; use sample forms for testing.</p>}
          <div className="ptp-progress-copy"><p>REQUIRED LOGS: <strong>{requiredComplete} / {challenge.requiredDocuments.length} COMPLETE</strong></p><div className="ptp-progress"><span style={{ width: `${requiredComplete / challenge.requiredDocuments.length * 100}%` }} /></div>{requiredComplete < challenge.requiredDocuments.length && <p className="ptp-missing">Incomplete evidence slots remain.</p>}</div>
          <button type="button" disabled={!data.ready || requiredComplete !== challenge.requiredDocuments.length || Boolean(submitted) || busyType === "submit"} onClick={submit} className="ptp-submit">{busyType === "submit" ? "SUBMITTING…" : submitted ? "CHALLENGE SUBMITTED" : "SUBMIT CHALLENGE"}</button>
        </section>

        </>}
        {submitted && !showIntro && <section className="ptp-results" aria-live="polite">
          <div><p className="ptp-kicker">SAFETY CHAMPION REVIEW</p><h2>{result?.grading_status === "graded" ? "Preview scores" : submitted ? "Forms accepted for email" : "Awaiting submission"}</h2></div>
          <div className="ptp-pending"><Sparkles size={21} /><div>
            {result?.grading_status === "graded" ? <p>Speed {result.speed_score}% · Accuracy {result.accuracy_score}% · Overall {result.overall_score}%.</p> : <p>{submitted ? "Review pending. Smartsheet holds the originals. The Culinary Platform does not store the files." : "Send the evidence to start review."}</p>}
            {result?.resultsAccepted && <p>The results email was accepted for delivery.</p>}
          </div></div>
        </section>}
        {!playerIntroOnly && <section className="ptp-leaderboard" aria-labelledby="ptp-high-scores">
          <div className="ptp-board-heading"><div><p>TRAINING PREVIEW</p><h1 id="ptp-high-scores"><Trophy aria-hidden="true" /> HIGH SCORES</h1></div><div className="ptp-sort" aria-label="Sort leaderboard"><button className={sortBy === "overallScore" ? "active" : ""} onClick={() => setSortBy("overallScore")}>Overall</button><button className={sortBy === "speedScore" ? "active" : ""} onClick={() => setSortBy("speedScore")}>Speed</button><button className={sortBy === "accuracyScore" ? "active" : ""} onClick={() => setSortBy("accuracyScore")}>Accuracy</button></div></div>
          <p className="ptp-fictional">{data.leaderboard.isPlaceholder ? "Fictional callsigns and placeholder scores - no operator data" : "Private test leaderboard. Overall is the average of Speed and Accuracy."}</p>
          <div className="ptp-score-grid">{leaderboard.map((entry, index) => <div key={entry.id} className={`ptp-score-row ${index === 0 ? "ptp-score-row--first" : ""}`}><span className="ptp-rank">{String(index + 1).padStart(2, "0")}</span><span className="ptp-callsign">{index === 0 && <span className="ptp-champion-star" aria-hidden="true">★</span>}{entry.callsign}{index === 0 && <span className="ptp-champion-star" aria-hidden="true">★</span>}</span><span><small>SPEED</small>{data.leaderboard.isPlaceholder ? entry.speedTime : entry.speedScore + "%"}</span><span><small>ACCURACY</small>{entry.accuracyScore}%</span><span><small>OVERALL</small>{entry.overallScore}{data.leaderboard.isPlaceholder ? "" : "%"}</span></div>)}</div>
        </section>}

      </div>
    </main>
  );
}

const THANK_YOU_DURATION_MS = 6000;

function SubmissionThanks({ onContinue }) {
  const title = useRef(null);
  useEffect(() => {
    title.current?.focus();
    const timer = window.setTimeout(onContinue, THANK_YOU_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [onContinue]);

  return <main className="ptp-shell ptp-thanks">
    <section className="ptp-arcade" aria-labelledby="ptp-thanks-title">
      <div className="ptp-arcade-screen">
        <div className="ptp-thanks-icon" aria-hidden="true"><Check size={30} strokeWidth={3} /></div>
        <p className="ptp-kicker">MISSION COMPLETE</p>
        <h1 id="ptp-thanks-title" ref={title} tabIndex={-1}>Thank you for your submission!</h1>
        <p>Your evidence is in for Safety Champion review.</p>
        <p>You will return to the challenge intro automatically.</p>
        <button type="button" className="ptp-submit ptp-start" onClick={onContinue}>Back to challenge intro</button>
      </div>
    </section>
  </main>;
}

function ChallengeStart({ challenge, ready, tester, playerName, setPlayerName, unitName, setUnitName, busy, onStart, introTitle, completed, onOpenQueue }) {
  return <section className="ptp-arcade" aria-labelledby="ptp-arcade-title">
    <div className="ptp-arcade-screen">
      <p className="ptp-kicker">MISSION BRIEFING / 01</p>
      <h1 id="ptp-arcade-title" ref={introTitle} tabIndex={-1}>Protect the Plate</h1>
      <h2>{challenge.title}</h2>
      <p className="ptp-arcade-scenario">{challenge.scenario.split("\n\n")[0]}</p>
      <ol className="ptp-arcade-rules">
        <li><strong>Investigate.</strong> Use QA records to trace receiving, storage, handling and cooking. Stick to what the records support.</li>
        <li><strong>Submit your evidence.</strong> Upload {challenge.requiredDocuments.length} required logs, plus up to {challenge.suggestedDocuments.length} supplementary logs.</li>
        <li><strong>Get scored.</strong> The Safety Champion scores Speed and Accuracy out of 100%. Overall is the average.</li>
      </ol>
    </div>
    {completed && <div className="ptp-player ptp-complete-status">
      <p role="status"><strong>Challenge submitted.</strong> No new attempt has been started.</p>
      {onOpenQueue && <button type="button" className="ptp-submit ptp-start" onClick={onOpenQueue}>Open Champion Queue</button>}
    </div>}
    <form className="ptp-player" onSubmit={onStart}>
      <div className="ptp-player-fields">
        <label htmlFor="ptp-player-name">Your name<input id="ptp-player-name" name="playerName" autoComplete="name" maxLength={80} required disabled={!ready || busy} value={playerName} onChange={(event) => setPlayerName(event.target.value)} /></label>
        <label htmlFor="ptp-unit-name">Unit number<input id="ptp-unit-name" name="unitName" autoComplete="organization" maxLength={80} required disabled={!ready || busy} value={unitName} onChange={(event) => setUnitName(event.target.value)} /></label>
      </div>
      <p id="ptp-start-conditions">{ready ? "The hidden timer starts when you press Start Challenge and stops when you submit." : tester ? "The Smartsheet connection is unavailable. No challenge can start." : "Read-only demo. Starting, sending and scoring require the designated tester’s SSMT account."}</p>
      <button aria-describedby="ptp-start-conditions" type="submit" className="ptp-submit ptp-start" disabled={!ready || busy || !playerName.trim() || !unitName.trim()}>{busy ? "Starting..." : completed ? "Start Another Challenge" : "Start Challenge"}</button>
    </form>
  </section>;
}

function DocumentSection({ documents, requirement, uploaded, busyType, disabled, onUpload, onRemove, previewUrls }) {
  return <section className="ptp-doc-section ptp-doc-section--unlabeled" aria-label={`${requirement === "required" ? "Required" : "Suggested"} evidence upload slots`}><div className="ptp-doc-grid">{documents.map((document, index) => <UploadTile key={document.type} document={document} slotNumber={index + 1} requirement={requirement} uploaded={uploaded.get(document.type)} busy={busyType === document.type} disabled={disabled} onUpload={onUpload} onRemove={onRemove} previewUrl={previewUrls.get(document.type)} />)}</div></section>;
}

function UploadTile({ document, slotNumber, requirement, uploaded, busy, disabled, onUpload, onRemove, previewUrl }) {
  const input = useRef(null); const [dragging, setDragging] = useState(false); const [localError, setLocalError] = useState("");
  const pick = (file) => { const result = validateProtectThePlateFile(file); if (!result.ok) { setLocalError(result.message); return; } setLocalError(""); onUpload(document.type, file); };
  const slotLabel = `${requirement === "required" ? "Required Log" : "Supplementary Log"} #${slotNumber}`;
  return <article className={`ptp-upload-tile ${requirement} ${dragging ? "dragging" : ""} ${uploaded ? "complete" : ""}`} aria-label={slotLabel} onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); if (!disabled) pick(event.dataTransfer.files?.[0]); }}><input ref={input} type="file" className="sr-only" aria-label={`Upload ${slotLabel.toLowerCase()}`} accept={acceptedFileInput()} disabled={disabled || busy} onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} /><div className="ptp-tile-top"><span className="ptp-doc-icon">{uploaded ? <Check size={27} /> : <FileText size={27} />}</span><span className="rounded-full bg-white/70 px-3 py-1 text-xs font-black uppercase tracking-widest text-slate-700">{slotLabel}</span></div>{uploaded ? <div className="ptp-uploaded"><strong>{uploaded.original_filename}</strong><span>{Math.ceil(uploaded.size_bytes / 1024)} KB · Selected</span><div>{previewUrl && <button type="button" onClick={() => window.open(previewUrl, "_blank", "noopener,noreferrer")}>Preview</button>}<button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}><RotateCcw size={14} /> Replace</button><button type="button" disabled={disabled || busy} onClick={() => onRemove(document.type)}><X size={14} /> Remove</button></div></div> : <button type="button" disabled={disabled || busy} className="ptp-drop-action" aria-label={`Choose file for ${slotLabel.toLowerCase()}`} onClick={() => input.current?.click()}><Upload size={19} /> {busy ? "Uploading securely…" : "Drop file or browse"}</button>}{localError && <p className="ptp-local-error" role="alert">{localError}</p>}</article>;
}

function AccessFailure({ onBack, message }) { return <main className="ptp-shell"><div className="ptp-access-failure"><Medal size={38} /><h1>Preview unavailable</h1><p>{message}</p><button onClick={onBack}><ArrowLeft size={17} /> Return to Draft Apps</button></div></main>; }

