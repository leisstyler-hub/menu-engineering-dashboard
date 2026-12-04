export const GRADING_STATUSES = Object.freeze(["pending", "in_review", "graded", "failed"]);

export function calculateOverallScore({ accuracyScore, speedScore, bonusScore }, rules) {
  const accuracy = Math.max(0, Number(accuracyScore) || 0);
  const bonus = Math.max(0, Number(bonusScore) || 0);
  const speed = accuracy >= Number(rules.minimumAccuracyForSpeedPoints || 0)
    ? Math.max(0, Number(speedScore) || 0)
    : 0;
  return Math.round((
    accuracy * Number(rules.accuracyWeight || 0)
    + speed * Number(rules.speedWeight || 0)
    + bonus * Number(rules.bonusWeight || 0)
  ) * 100) / 100;
}

// Integration seam for a future document-aware grading engine.
// Initial submissions intentionally remain pending and receive no fabricated score.
export async function queueProtectThePlateGrading({ submissionId }) {
  return {
    submissionId,
    gradingStatus: "pending",
    accuracyScore: null,
    speedScore: null,
    bonusScore: null,
    overallScore: null,
    provider: "pending-grading-placeholder",
  };
}

