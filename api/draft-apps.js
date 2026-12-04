import { failure, identity } from "../lib/ssmtServer.js";
import { isDraftAppReviewer } from "../config/protectThePlate.js";
import { protectThePlateHeaders, sendProtectThePlateError } from "../lib/protectThePlateServer.js";

export default async function handler(req, res) {
  protectThePlateHeaders(res);
  try {
    if (req.method !== "GET" || req.query?.action !== "session") throw failure("Not found.", 404);
    const actor = await identity(req);
    if (!isDraftAppReviewer(actor)) throw failure("Draft Apps access is not assigned to this account.", 403);
    return res.status(200).json({
      ok: true,
      member: { name: actor.display_name, role: actor.work_role },
      apps: [{ id: "protectThePlate", title: "Protect The Plate", status: "Internal preview", description: "Gamified food safety QA documentation challenge." }],
    });
  } catch (error) {
    return sendProtectThePlateError(res, error);
  }
}

