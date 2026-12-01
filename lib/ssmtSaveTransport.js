import { gunzipSync } from "node:zlib";
import { failure } from "./ssmtServer.js";

export function decodeSaveWorkspace(body) {
  if (body.workspaceEncoding === undefined && body.compressedWorkspace === undefined) return body.workspace;
  if (body.workspace !== undefined || body.workspaceEncoding !== "gzip-base64-json-v1" ||
      typeof body.compressedWorkspace !== "string" || !body.compressedWorkspace.length)
    throw failure("Invalid compressed save request. Your draft has not been saved.");
  if (body.compressedWorkspace.length > 4000000)
    throw failure("Compressed save exceeds the safe size. Download your private draft.", 413);
  if (body.compressedWorkspace.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(body.compressedWorkspace) ||
      Buffer.from(body.compressedWorkspace, "base64").toString("base64") !== body.compressedWorkspace)
    throw failure("Invalid compressed save request. Your draft has not been saved.");
  try {
    const json = gunzipSync(Buffer.from(body.compressedWorkspace, "base64"), { maxOutputLength: 40000000 });
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json));
  } catch {
    throw failure("Compressed save is invalid or exceeds the safe decoded size. Download your private draft.");
  }
}
