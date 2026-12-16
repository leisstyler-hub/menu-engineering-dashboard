import { failure } from "./ssmtServer.js";

export const PROTECT_THE_PLATE_TEST_RECIPIENT = "Alexander.Neuse@compass-usa.com";

const BASE = "https://api.smartsheet.com/2.0";
const TITLES = ["Review ID", "Elapsed time", "Speed %", "Accuracy %", "Overall %"];
const idOf = (id) => {
  if (!Number.isSafeInteger(id) || id <= 0) throw Object.assign(failure("Smartsheet did not confirm the requested change.", 503), { mayHaveSent: true });
  return id;
};

export function createProtectThePlateSmartsheet({ env = process.env, fetcher = fetch } = {}) {
  const ready = () => Boolean(env.SMARTSHEET_ACCESS_TOKEN);
  async function request(path, method, body, headers = {}) {
    if (!ready()) throw failure("The existing Smartsheet connection is unavailable.", 503);
    let response;
    try {
      response = await fetcher(BASE + path, {
        method,
        headers: { Authorization: "Bearer " + env.SMARTSHEET_ACCESS_TOKEN, "Content-Type": "application/json", ...headers },
        body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw Object.assign(failure("Smartsheet did not confirm the request. Check the preview before retrying.", 503), { mayHaveSent: true });
    }
    if (!response.ok) {
      throw Object.assign(failure("Smartsheet could not complete the preview request.", 503), { mayHaveSent: response.status >= 500 });
    }
    const data = await response.json().catch(() => null);
    if (data?.resultCode !== 0) throw Object.assign(failure("Smartsheet returned an unconfirmed result.", 503), { mayHaveSent: true });
    return data;
  }
  const workspace = async () => idOf((await request("/workspaces", "POST", { name: "Protect the Plate — Private Alex Preview" })).result?.id);
  async function createSheet(workspaceId) {
    const result = (await request("/workspaces/" + idOf(workspaceId) + "/sheets", "POST", {
      name: "Protect the Plate — Alex Email Preview",
      columns: TITLES.map((title, index) => ({ title, type: "TEXT_NUMBER", ...(index === 0 ? { primary: true } : {}) })),
    })).result;
    const columns = Object.fromEntries(TITLES.map(title => [title, idOf(result?.columns?.find(c => c.title === title)?.id)]));
    return { sheet: idOf(result?.id), columns };
  }
  const cells = (setup, values) => Object.entries(values).map(([title, value]) => ({
    columnId: idOf(setup.columns[title]), value, strict: false,
  }));
  async function createRow(setup, id, elapsed) {
    const result = (await request("/sheets/" + idOf(setup.sheet) + "/rows", "POST", [
      { toBottom: true, cells: cells(setup, { "Review ID": id, "Elapsed time": elapsed }) },
    ])).result;
    return idOf(result?.[0]?.id);
  }
  async function upload(setup, rowId, attachment) {
    const bytes = Buffer.from(attachment.content, "base64");
    await request("/sheets/" + idOf(setup.sheet) + "/rows/" + idOf(rowId) + "/attachments", "POST", bytes, {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="' + encodeURIComponent(attachment.filename) + '"',
      "Content-Length": String(bytes.length),
    });
  }
  async function send({ kind, text, setup, rowId, scores }) {
    // The actor/recipient is determined server-side. Do not CC the sheet owner.
    if (kind === "results") {
      await request("/sheets/" + idOf(setup.sheet) + "/rows", "PUT", [{
        id: idOf(rowId), cells: cells(setup, { "Speed %": scores.speed_score, "Accuracy %": scores.accuracy_score, "Overall %": scores.overall_score }),
      }]);
    }
    await request("/sheets/" + idOf(setup.sheet) + "/rows/emails", "POST", {
      rowIds: [idOf(rowId)],
      columnIds: (kind === "review" ? ["Elapsed time"] : ["Speed %", "Accuracy %", "Overall %"]).map(title => idOf(setup.columns[title])),
      includeAttachments: kind === "review",
      includeDiscussions: false,
      ccMe: false,
      sendTo: [{ email: PROTECT_THE_PLATE_TEST_RECIPIENT }],
      subject: kind === "review" ? "[Protect the Plate preview] Review and score this challenge" : "[Protect the Plate preview] Your challenge results",
      message: text,
    });
  }
  async function deletePreviewRow(setup, rowId) {
    await request("/sheets/" + idOf(setup.sheet) + "/rows?ids=" + idOf(rowId) + "&ignoreRowsNotFound=true", "DELETE");
  }
  return { ready, workspace, createSheet, createRow, upload, send, deletePreviewRow };
}
