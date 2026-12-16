import { failure } from "../lib/ssmtServer.js";
import { CHICKEN_SANDWICH_CHALLENGE, protectThePlateHeaders, requireProtectThePlateAccess, sendProtectThePlateError } from "../lib/protectThePlateServer.js";
import { PREVIEW_LEADERBOARD } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { canRunProtectThePlateEmailPreview, previewEmailReady, protectThePlateEmailPreview as preview, publicEmailPreviewAttempt } from "../lib/protectThePlateEmailPreview.js";

function workspace(row, tester) {
  const submission = publicEmailPreviewAttempt(row);
  const pending = submission?.submitted_at && submission.reviewAccepted && submission.grading_status !== "graded";
  const unsentResult = submission?.reviewAccepted && submission.grading_status === "graded" && !submission.resultsAccepted;
  const entries = !tester ? PREVIEW_LEADERBOARD : submission?.grading_status === "graded" ? [{
    id: submission.id, callsign: submission.playerName || "ALEX TEST",
    speedScore: submission.speed_score, accuracyScore: submission.accuracy_score, overallScore: submission.overall_score,
  }] : [];
  return {
    champion: tester ? { pending: pending ? [submission] : [], resultsPending: unsentResult ? [submission] : [] } : null,
    leaderboard: { entries, isPlaceholder: !tester },
  };
}

export default async function handler(req, res) {
  protectThePlateHeaders(res);
  try {
    if (!["GET", "POST"].includes(req.method)) throw failure("Method not allowed.", 405);
    const actor = await requireProtectThePlateAccess(req, { mutation: req.method === "POST" });
    const tester = canRunProtectThePlateEmailPreview(actor);
    const ready = tester && previewEmailReady();
    const action = req.method === "GET" ? req.query?.action : req.body?.action;
    if (req.method === "GET" && action === "bootstrap") {
      const row = tester ? await preview.read(actor) : null;
      return res.status(200).json({ ok: true, preview: true, tester, ready, challenge: CHICKEN_SANDWICH_CHALLENGE,
        attempt: { submission: publicEmailPreviewAttempt(row), documents: [] }, ...workspace(row, tester) });
    }
    if (!tester || req.method !== "POST") throw failure("Not found.", 404);
    if (!ready) throw failure("Preview sender is not configured. No email was sent.", 503);
    const commands = { start: () => preview.start(actor, req.body), submit: () => preview.submit(actor, req.body), grade: () => preview.grade(actor, req.body) };
    if (!Object.hasOwn(commands, action)) throw failure("Not found.", 404);
    const row = await commands[action]();
    return res.status(200).json({ ok: true, submission: publicEmailPreviewAttempt(row), documents: [], ...workspace(row, tester) });
  } catch (error) {
    if (!error.statusCode || error.statusCode >= 500 && error.statusCode !== 503) return sendProtectThePlateError(res, failure("The preview could not complete the request. No evidence files were saved in the platform.", 503));
    return sendProtectThePlateError(res, error);
  }
}
