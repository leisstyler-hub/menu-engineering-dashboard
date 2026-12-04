import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Clock3, FileText, Gauge, Medal, RotateCcw, ShieldAlert, Sparkles, Trophy, Upload, X } from "lucide-react";
import { acceptedFileInput, validateProtectThePlateFile } from "./protectThePlateValidation.js";
import "./protectThePlate.css";

async function json(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok !== true) throw Object.assign(new Error(payload.message || "Protect The Plate could not complete the request."), { status: response.status });
  return payload;
}

function elapsedLabel(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  return `${minutes}:${(seconds % 60).toString().padStart(2, "0")}`;
}

export default function ProtectThePlate({ onBackToDraftApps }) {
  const [data, setData] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState("");
  const [busyType, setBusyType] = useState("");
  const [sortBy, setSortBy] = useState("overallScore");
  const [now, setNow] = useState(Date.now());
  const [submitted, setSubmitted] = useState(null);
  const previewUrls = useRef(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const bootstrap = await json(await fetch("/api/protect-the-plate?action=bootstrap", { credentials: "same-origin" }));
        if (cancelled) return;
        let attempt = bootstrap.attempt;
        if (!attempt?.submission) {
          attempt = await json(await fetch("/api/protect-the-plate", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start" }) }));
        }
        if (!cancelled) {
          setData({ ...bootstrap, attempt });
          setDocuments(attempt.documents || []);
          if (attempt.submission?.submitted_at) setSubmitted({ submission: attempt.submission, grading: { gradingStatus: attempt.submission.grading_status } });
        }
      } catch (caught) { if (!cancelled) setError(caught.message); }
    })();
    return () => {
      cancelled = true;
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    if (!data?.attempt?.submission?.started_at || submitted) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [data, submitted]);

  const challenge = data?.challenge;
  const uploaded = useMemo(() => new Map(documents.map((document) => [document.document_type, document])), [documents]);
  const requiredComplete = challenge ? challenge.requiredDocuments.filter((document) => uploaded.has(document.type)).length : 0;
  const elapsedSeconds = data?.attempt?.submission?.started_at ? Math.max(0, Math.floor((now - Date.parse(data.attempt.submission.started_at)) / 1000)) : 0;
  const leaderboard = useMemo(() => [...(data?.leaderboard?.entries || [])].sort((a, b) => Number(b[sortBy]) - Number(a[sortBy])), [data, sortBy]);

  const uploadFile = async (documentType, file) => {
    const validation = validateProtectThePlateFile(file);
    if (!validation.ok) { setError(validation.message); return; }
    setError("");
    setBusyType(documentType);
    try {
      const response = await fetch("/api/protect-the-plate-upload", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": validation.contentType,
          "X-File-Name": encodeURIComponent(file.name),
          "X-File-Size": String(file.size),
          "X-Submission-Id": data.attempt.submission.id,
          "X-Document-Type": documentType,
        },
        body: file,
      });
      const payload = await json(response);
      const old = previewUrls.current.get(documentType);
      if (old) URL.revokeObjectURL(old);
      previewUrls.current.set(documentType, URL.createObjectURL(file));
      setDocuments(payload.documents || []);
    } catch (caught) { setError(caught.message); }
    finally { setBusyType(""); }
  };

  const removeDocument = async (documentType) => {
    const document = uploaded.get(documentType);
    if (!document) return;
    setBusyType(documentType);
    try {
      const payload = await json(await fetch("/api/protect-the-plate", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "remove-document", submissionId: data.attempt.submission.id, documentId: document.id }) }));
      setDocuments(payload.documents || []);
      const url = previewUrls.current.get(documentType);
      if (url) URL.revokeObjectURL(url);
      previewUrls.current.delete(documentType);
    } catch (caught) { setError(caught.message); }
    finally { setBusyType(""); }
  };

  const submit = async () => {
    setBusyType("submit"); setError("");
    try {
      const payload = await json(await fetch("/api/protect-the-plate", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "submit", submissionId: data.attempt.submission.id }) }));
      setSubmitted(payload);
    } catch (caught) { setError(caught.message); }
    finally { setBusyType(""); }
  };

  if (error && !data) return <AccessFailure onBack={onBackToDraftApps} message={error} />;
  if (!data) return <div className="ptp-shell"><p className="ptp-loading">Loading protected challenge…</p></div>;

  return (
    <main className="ptp-shell">
      <div className="ptp-wrap">
        <div className="ptp-topline"><button type="button" onClick={onBackToDraftApps} className="ptp-back"><ArrowLeft size={17} /> Draft Apps</button><span className="ptp-preview-badge">Authorized preview · feature disabled for operators</span></div>
        <section className="ptp-leaderboard" aria-labelledby="ptp-high-scores">
          <div className="ptp-board-heading"><div><p>TRAINING PREVIEW</p><h1 id="ptp-high-scores"><Trophy aria-hidden="true" /> HIGH SCORES</h1></div><div className="ptp-sort" aria-label="Sort leaderboard"><button className={sortBy === "overallScore" ? "active" : ""} onClick={() => setSortBy("overallScore")}>Overall</button><button className={sortBy === "speedScore" ? "active" : ""} onClick={() => setSortBy("speedScore")}>Speed</button><button className={sortBy === "accuracyScore" ? "active" : ""} onClick={() => setSortBy("accuracyScore")}>Accuracy</button></div></div>
          <p className="ptp-fictional">Fictional callsigns and placeholder scores — no operator data</p>
          <div className="ptp-score-grid">{leaderboard.map((entry, index) => <div key={entry.id} className="ptp-score-row"><span className="ptp-rank">{String(index + 1).padStart(2, "0")}</span><span className="ptp-callsign">{entry.callsign}</span><span><small>SPEED</small>{entry.speedTime}</span><span><small>ACCURACY</small>{entry.accuracyScore}%</span><span><small>OVERALL</small>{entry.overallScore}</span></div>)}</div>
        </section>

        <section className="ptp-mission">
          <div><p className="ptp-kicker">MISSION 01 · {challenge.difficulty}</p><h2>{challenge.title}</h2><p className="ptp-objective"><ShieldAlert size={20} /> <strong>Objective:</strong> {challenge.objective}</p></div>
          <div className="ptp-timer"><Clock3 size={20} /><span><small>ELAPSED</small>{elapsedLabel(submitted?.submission?.elapsed_seconds ?? elapsedSeconds)}</span></div>
          <div className="ptp-narrative">{challenge.scenario.split("\n\n").map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
          <div className="ptp-reference"><Gauge size={19} /><span><strong>{challenge.safetyReference.fahrenheit}°F ({challenge.safetyReference.celsius}°C)</strong> educational chicken final-temperature reference. {challenge.safetyReference.caveat}</span></div>
          <p className="ptp-evidence-note">Evaluate what the records support. Missing, incomplete, or contradictory records are not proof that handling was safe.</p>
        </section>

        <DocumentSection title="Required QA logs" subtitle="Complete every mission objective before submitting." documents={challenge.requiredDocuments} requirement="required" uploaded={uploaded} busyType={busyType} disabled={Boolean(submitted)} onUpload={uploadFile} onRemove={removeDocument} previewUrls={previewUrls.current} />
        <DocumentSection title="Suggested supporting logs" subtitle="Optional records may strengthen the investigation and support future bonus accuracy points." documents={challenge.suggestedDocuments} requirement="suggested" uploaded={uploaded} busyType={busyType} disabled={Boolean(submitted)} onUpload={uploadFile} onRemove={removeDocument} previewUrls={previewUrls.current} />

        <section className="ptp-submit-panel">
          <div className="ptp-progress-copy"><p>REQUIRED LOGS: <strong>{requiredComplete} / {challenge.requiredDocuments.length} COMPLETE</strong></p><div className="ptp-progress"><span style={{ width: `${requiredComplete / challenge.requiredDocuments.length * 100}%` }} /></div>{requiredComplete < challenge.requiredDocuments.length && <p className="ptp-missing">Missing: {challenge.requiredDocuments.filter((document) => !uploaded.has(document.type)).map((document) => document.name).join(", ")}</p>}</div>
          <button type="button" disabled={requiredComplete !== challenge.requiredDocuments.length || Boolean(submitted) || busyType === "submit"} onClick={submit} className="ptp-submit">{busyType === "submit" ? "SUBMITTING…" : submitted ? "CHALLENGE SUBMITTED" : "SUBMIT CHALLENGE"}</button>
        </section>

        <section className="ptp-results" aria-live="polite"><div><p className="ptp-kicker">RESULTS & SCORING</p><h2>{submitted ? "Documentation secured" : "Awaiting submission"}</h2></div><div className="ptp-pending"><Sparkles size={21} /><div><strong>{submitted ? "Grading pending" : "No score yet"}</strong><p>{submitted ? "The modular grading service has recorded this submission for future review. No mock score has been awarded." : "Accuracy, speed, bonus, and overall scores will appear here after submission and backend grading."}</p></div></div><div className="ptp-score-placeholders"><span><small>ACCURACY</small>—</span><span><small>SPEED</small>—</span><span><small>BONUS</small>—</span><span><small>OVERALL</small>—</span></div></section>
      </div>
    </main>
  );
}

function DocumentSection({ title, subtitle, documents, requirement, uploaded, busyType, disabled, onUpload, onRemove, previewUrls }) {
  return <section className="ptp-doc-section"><div className="ptp-section-heading"><div><p className="ptp-kicker">{requirement === "required" ? "MISSION OBJECTIVES" : "BONUS EVIDENCE"}</p><h2>{title}</h2><p>{subtitle}</p></div><span>{documents.filter((document) => uploaded.has(document.type)).length}/{documents.length}</span></div><div className="ptp-doc-grid">{documents.map((document) => <UploadTile key={document.type} document={document} requirement={requirement} uploaded={uploaded.get(document.type)} busy={busyType === document.type} disabled={disabled} onUpload={onUpload} onRemove={onRemove} previewUrl={previewUrls.get(document.type)} />)}</div></section>;
}

function UploadTile({ document, requirement, uploaded, busy, disabled, onUpload, onRemove, previewUrl }) {
  const input = useRef(null); const [dragging, setDragging] = useState(false); const [localError, setLocalError] = useState("");
  const pick = (file) => { const result = validateProtectThePlateFile(file); if (!result.ok) { setLocalError(result.message); return; } setLocalError(""); onUpload(document.type, file); };
  return <article className={`ptp-upload-tile ${requirement} ${dragging ? "dragging" : ""} ${uploaded ? "complete" : ""}`} onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); if (!disabled) pick(event.dataTransfer.files?.[0]); }}><input ref={input} type="file" className="sr-only" accept={acceptedFileInput()} disabled={disabled || busy} onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ""; }} /><div className="ptp-tile-top"><span className="ptp-doc-icon">{uploaded ? <Check size={27} /> : <FileText size={27} />}</span><span className="ptp-requirement">{requirement}</span></div><h3>{document.name}</h3><p>{document.purpose}</p>{uploaded ? <div className="ptp-uploaded"><strong>{uploaded.original_filename}</strong><span>{Math.ceil(uploaded.size_bytes / 1024)} KB · Upload complete</span><div>{previewUrl && <button type="button" onClick={() => window.open(previewUrl, "_blank", "noopener,noreferrer")}>Preview</button>}<button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}><RotateCcw size={14} /> Replace</button><button type="button" disabled={disabled || busy} onClick={() => onRemove(document.type)}><X size={14} /> Remove</button></div></div> : <button type="button" disabled={disabled || busy} className="ptp-drop-action" onClick={() => input.current?.click()}><Upload size={19} /> {busy ? "Uploading securely…" : "Drop file or browse"}</button>}{localError && <p className="ptp-local-error" role="alert">{localError}</p>}</article>;
}

function AccessFailure({ onBack, message }) { return <main className="ptp-shell"><div className="ptp-access-failure"><Medal size={38} /><h1>Preview unavailable</h1><p>{message}</p><button onClick={onBack}><ArrowLeft size={17} /> Return to Draft Apps</button></div></main>; }

