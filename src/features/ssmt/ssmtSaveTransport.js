// Transport only: the server still authorizes, validates and atomically saves the draft.
export async function decodeWorkspaceResponse(data) {
  if (data.workspaceEncoding === undefined) return data;
  if (data.workspaceEncoding !== "gzip-base64-json-v1" || data.workspace !== undefined ||
      typeof data.compressedWorkspace !== "string" || data.compressedWorkspace.length > 4000000)
    throw new Error("Shared workspace transport is invalid. No save is permitted.");
  try {
    const bytes = Uint8Array.from(atob(data.compressedWorkspace), c => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
    const chunks = []; let size = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 40000000) { await reader.cancel(); throw new Error("Decoded workspace exceeds safe size."); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const json = new TextDecoder("utf-8", { fatal: true }).decode(await new Blob(chunks).arrayBuffer());
    const { workspaceEncoding, compressedWorkspace, ...rest } = data;
    return { ...rest, workspace: JSON.parse(json) };
  } catch {
    throw new Error("Shared workspace could not be decoded. No save is permitted.");
  }
}

export async function encodeSaveWorkspace(body) {
  if (!body?.workspace) return body;
  const json = JSON.stringify(body.workspace);
  const bytes = new TextEncoder().encode(json);
  if (bytes.length > 40000000)
    throw new Error("This workspace exceeds the safe save size. Download your private draft and contact an administrator.");
  if (bytes.length < 256000) return body;
  if (typeof CompressionStream !== "function") {
    if (new TextEncoder().encode(JSON.stringify({ action: "save", ...body })).length < 4000000) return body;
    throw new Error("This browser cannot compress this large save. Download your private draft before changing browsers or reloading.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  if (compressed.length > 3000000)
    throw new Error("This workspace exceeds the safe save size. Download your private draft and contact an administrator.");
  let binary = "";
  for (let offset = 0; offset < compressed.length; offset += 16384)
    binary += String.fromCharCode(...compressed.subarray(offset, offset + 16384));
  const { workspace, ...rest } = body;
  return { ...rest, workspaceEncoding: "gzip-base64-json-v1", compressedWorkspace: btoa(binary) };
}
