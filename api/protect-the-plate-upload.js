import { protectThePlateHeaders } from "../lib/protectThePlateServer.js";

// Legacy attachment persistence is retired. The preview emails files in memory on Submit.
export default function handler(_req, res) {
  protectThePlateHeaders(res);
  return res.status(410).json({ ok: false, message: "Upload storage is disabled. Select files in Protect the Plate and send them with the submission." });
}
