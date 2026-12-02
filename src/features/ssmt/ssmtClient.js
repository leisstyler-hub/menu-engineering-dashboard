import { encodeSaveWorkspace, decodeWorkspaceResponse } from "./ssmtSaveTransport.js";
let authEpoch=0;
export async function ssmtRequest(action, body) {
  const requestEpoch=authEpoch;
  if (["save","command"].includes(action) && body) body = await encodeSaveWorkspace(body);
  const loadEncoding = action === "workspace" && typeof DecompressionStream === "function" ? "&encoding=gzip-base64-json-v1" : "";
  const response = await fetch(
    `/api/ssmt${body === undefined ? `?action=${encodeURIComponent(action)}${loadEncoding}` : ""}`,
    body === undefined
      ? { credentials: "same-origin", signal: AbortSignal.timeout(25000) }
      : {
          method: "POST",
          signal: AbortSignal.timeout(25000),
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...body }),
        },
  );
  let data = await response.json().catch(()=>({}));
  if(action === "command" && data?.workspaceEncoding) data = await decodeWorkspaceResponse(data);
  if (!response.ok || !data || typeof data!=="object" || data.ok !== true) {
    if(requestEpoch===authEpoch && response.status===401 && !["login","exchange","reset","password","status","calendar","logout"].includes(action) && typeof window!=="undefined") window.dispatchEvent(new CustomEvent("ssmt-session-expired"));
    throw Object.assign(new Error(data?.message || (response.status === 413
      ? "The save request is too large. Download your private draft before reloading."
      : "SSMT request failed.")), {
      status: response.status,
      details: data,
    });
  }
  if (["workspace","command"].includes(action)) data = await decodeWorkspaceResponse(data);
  if(["login","exchange","logout"].includes(action))authEpoch++;
  return data;
}
