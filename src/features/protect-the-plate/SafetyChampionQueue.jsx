import React from "react";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles", year: "numeric", month: "short", day: "numeric",
  hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

function SubmissionTime({ value }) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime())
    ? <time dateTime={value}>{dateFormat.format(date)}</time> : "Not recorded";
}

function elapsed(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "Not recorded";
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

function ReviewCard({ entry, retry, disabled, onGrade }) {
  const handleSubmit = (event) => {
    event.preventDefault();
    if (disabled) return;
    if (retry) { onGrade(entry); return; }
    const values = new FormData(event.currentTarget);
    const speed = values.get("speed");
    const accuracy = values.get("accuracy");
    if (!speed || !accuracy) return;
    onGrade(entry, { speed: Number(speed), accuracy: Number(accuracy) });
  };
  return <article className="ptp-review-card" aria-label={retry ? "Results email pending" : "Submission awaiting scores"}>
    <p className="ptp-kicker">{retry ? "RESULTS DELIVERY" : "READY FOR REVIEW"}</p>
    <h3>{entry.playerName || "Name not recorded"}</h3>
    <dl>
      <div><dt>Unit number</dt><dd>{entry.unitName || "Not recorded"}</dd></div>
      <div><dt>Submitted</dt><dd><SubmissionTime value={entry.submitted_at} /></dd></div>
      <div><dt>Elapsed time</dt><dd>{elapsed(entry.elapsed_seconds)}</dd></div>
    </dl>
    {retry ? <p>Scores are saved on the leaderboard. The results email still needs delivery.</p>
      : <p>Review the original logs in the Smartsheet email before scoring.</p>}
    <form onSubmit={handleSubmit} className="ptp-review-form">
      {!retry && <div className="ptp-player-fields">
        <label>Speed %<input name="speed" type="number" inputMode="decimal" min="0" max="100" step="any" required disabled={disabled} /></label>
        <label>Accuracy %<input name="accuracy" type="number" inputMode="decimal" min="0" max="100" step="any" required disabled={disabled} /></label>
      </div>}
      <button type="submit" className="ptp-submit ptp-start" disabled={disabled}>{retry ? "Retry results email" : "Submit scores"}</button>
    </form>
  </article>;
}

export default function SafetyChampionQueue({ champion, ready, busy, onGrade }) {
  const pending = champion.pending || [];
  const resultsPending = champion.resultsPending || [];
  return <section className="ptp-champion-queue" aria-labelledby="ptp-queue-title">
    <header>
      <div><p className="ptp-kicker">PROTECT THE PLATE / SAFETY CHAMPION</p><h1 id="ptp-queue-title" tabIndex={-1}>Champion Queue</h1></div>
      <p className="ptp-queue-counter" role="status">{pending.length} awaiting scores</p>
    </header>
    {!ready && <p className="ptp-queue-empty">Smartsheet is unavailable. Scoring is temporarily paused.</p>}
    {pending.length === 0 && resultsPending.length === 0 && <p className="ptp-queue-empty">No submissions waiting to be scored.</p>}
    {pending.map((entry) => <ReviewCard key={entry.id} entry={entry} disabled={busy || !ready} onGrade={onGrade} />)}
    {resultsPending.map((entry) => <ReviewCard key={entry.id + "-results"} entry={entry} retry disabled={busy || !ready} onGrade={onGrade} />)}
  </section>;
}
