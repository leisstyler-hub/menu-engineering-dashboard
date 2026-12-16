// Launch control for Protect The Plate.
// Keep false until a Release-Authorized Admin explicitly approves launch.
export const PROTECT_THE_PLATE_ENABLED = false;

export const DRAFT_APP_REVIEWER_NAMES = Object.freeze(["alex", "natasha", "tyler", "chandon"]);

export const PROTECT_THE_PLATE_ROUTE = "protectThePlate";
export const PROTECT_THE_PLATE_BUCKET = "protect-the-plate-qa";
export const PROTECT_THE_PLATE_MAX_FILE_BYTES = 10 * 1024 * 1024;

export const PROTECT_THE_PLATE_ALLOWED_FILE_TYPES = Object.freeze({
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "text/csv": [".csv"],
  "application/csv": [".csv"],
});

export function protectThePlateServerAvailable(env = process.env) {
  return PROTECT_THE_PLATE_ENABLED || env.PROTECT_THE_PLATE_PREVIEW_ENABLED === "true";
}

// These are Alex's known company account aliases, not additional mail recipients.
// Callers pass the verified SSMT member, never participant form fields.
const PREVIEW_TESTER_EMAILS = new Set(["alex.neuse@compass-usa.com", "alexander.neuse@compass-usa.com"]);

export function isProtectThePlatePreviewTester(member) {
  return member?.active === true && PREVIEW_TESTER_EMAILS.has(String(member.email || "").trim().toLowerCase());
}

export function isDraftAppReviewer(member) {
  if (isProtectThePlatePreviewTester(member)) return true;
  const displayName = String(member?.display_name || member?.name || "").trim().toLowerCase().split(/\s+/)[0];
  return DRAFT_APP_REVIEWER_NAMES.includes(displayName);
}


export const PROTECT_THE_PLATE_EMAIL_TOTAL_BYTES = 3 * 1024 * 1024;
