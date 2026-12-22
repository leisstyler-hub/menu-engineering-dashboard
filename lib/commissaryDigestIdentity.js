export const DIGEST_RECORD_PREFIX = "commissaryDigest|";
export const DRAFT_RECORD_PREFIX = "commissaryDraft|";
export const isCommissaryDigestRecord = (id) => /^commissary(?:digest|draft)(?:\||$)/i.test(String(id || "").trim());
