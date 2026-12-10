import useSsmtSessionGuard from "./useSsmtSessionGuard.js";
import SsmtPresence from './SsmtPresence.jsx';
import './ssmtRevamp.css';
import SsmtSessionRecovery from "./SsmtSessionRecovery.jsx";
import { useSsmtDialog } from "./ssmtDialog.js";
import {
  getSsmtRedirectToken,
  getSsmtRecovery,
  clearSsmtRedirectToken,
} from "./ssmtAuthRedirect.js";
import React, { useEffect, useState } from "react";
import { History } from "lucide-react";
import { ssmtRequest } from "./ssmtClient.js";
const cls =
  "rounded border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900";
export default function SsmtAccessGate({ children, onBack }) {
  const [state, setState] = useState("loading"),
    [member, setMember] = useState(null),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [setup, setSetup] = useState(false),
    [panel, setPanel] = useState(""),
    [recovery, setRecovery] = useState(() => new URLSearchParams(window.location.search).get("ssmt") === "setup");
  const [sessionExpiry,setSessionExpiry]=useState(null);
  const guard=useSsmtSessionGuard(member,state==="ready"&&!setup,sessionExpiry);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await ssmtRequest("status");
        if (!active) return;
        if (!status.enabled) {
          setState("legacy");
          return;
        }
        const accessToken = getSsmtRedirectToken();
        if (getSsmtRecovery()) {
          // Opening the email must not consume its token before password submission.
          setSetup(true);
          setState("ready");
          return;
        }
        if (accessToken) {
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}`,
          );
          let result;
          try {
            result = await ssmtRequest("exchange", { accessToken });
          } catch (error) {
            clearSsmtRedirectToken();
            if (active) {
              setRecovery(true);
              setState("login");
              setMessage(error.status === 401 || error.status === 403
                ? "This reset link is expired or already used. Enter your email to request a new reset email."
                : "The reset link could not be verified. Please try again or request a new reset email.");
            }
            return;
          }
          clearSsmtRedirectToken();
          if (active) {
            setMember(result.member);
            setSessionExpiry(result.expiresAt);
            setSetup(true);
            setState("ready");
          }
          return;
        }
        if (recovery) {
          setState("login");
          setMessage("This reset link is expired, already used, or incomplete. Enter your email to request a new reset email, then open the newest link.");
          return;
        }
        try {
          const result = await ssmtRequest("session");
          if (active) {
            setMember(result.member);
            setSessionExpiry(result.expiresAt);
            setState("ready");
          }
        } catch (e) {
          if (active) {
            setState("login");
            if (e.status !== 401) setMessage(e.message);
          }
        }
      } catch {
        if (active) {
          setState("error");
          setMessage(
            "SSMT access could not be verified. If you opened a reset email, request a new link from the sign-in screen.",
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  function clearRecoveryRoute() {
    clearSsmtRedirectToken();
    const url = new URL(window.location.href);
    url.searchParams.delete("ssmt");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
  async function act(action) {
    setBusy(true);
    setMessage("");
    try {
      const recoveryLink = getSsmtRecovery();
      if (action === "password" && recoveryLink) {
        const session = await ssmtRequest("exchange", recoveryLink);
        clearSsmtRedirectToken();
        setMember(session.member);
        setSessionExpiry(session.expiresAt);
      }
      const result = await ssmtRequest(action, { email, password });
      setPassword("");
      if (action === "login") {
        setMember(result.member);
            setSessionExpiry(result.expiresAt);
        setState("ready");
      } else if (action === "password") {
        clearRecoveryRoute();
        setSetup(false);
        setMessage("Password updated.");
      } else setMessage(result.message);
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (state === "legacy") return children(null);
  if (state !== "ready" || setup)
    return (
      <main className="mx-auto my-8 max-w-lg space-y-4 rounded-xl border bg-white p-6 text-slate-950">
        <button className={cls} onClick={() => { clearRecoveryRoute(); onBack(); }}>
          Back to Platform
        </button>
        <h1 className="text-2xl font-black">
          SSMT {setup ? "Set your password" : recovery ? "Reset your password" : "Sign in"}
        </h1>
        <p>
          Invite-only individual access. The rest of Culinary Tools remains
          accessible.
        </p>
        {state === "loading" ? (
          <p>Checking SSMT access…</p>
        ) : state === "error" ? null : (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              act(setup ? "password" : recovery ? "reset" : "login");
            }}
          >
            {!setup && (
              <label className="block">
                Email
                <input
                  className={`${cls} block w-full`}
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            {(!recovery || setup) && <label className="block">
              {setup ? "New password" : "Password"}
              <input
                className={`${cls} block w-full`}
                type="password"
                autoComplete={setup ? "new-password" : "current-password"}
                minLength={setup ? 12 : undefined}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>}
            <button className={cls} disabled={busy}>
              {setup ? "Set password" : recovery ? "Send new reset email" : "Sign in to SSMT"}
            </button>
            {!setup && (
              <button
                className={cls}
                type="button"
                disabled={busy}
                onClick={() => recovery ? (clearRecoveryRoute(), setRecovery(false)) : act("reset")}
              >
                {recovery ? "Back to sign in" : "Reset password"}
              </button>
            )}
          </form>
        )}
        {message && <p role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm font-bold">{message}</p>}
      </main>
    );
  return (
    <>
      <div hidden={!!guard.block} inert={guard.block?"":undefined}>
      <div className="ssmt-shell-header">
        <button className={cls} onClick={async()=>{if(await guard.canChangePassword())onBack();else setMessage('Exit paused: shared save is not confirmed. Save or download your private draft before leaving.');}}>Exit SSMT</button>
        <strong>{member.name || member.email}</strong>
        <span>
          {member.role}
          {member.isAdmin ? " • Admin" : ""}
        </span>
        <button className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border-2 border-indigo-700 bg-indigo-700 px-5 py-3 text-base font-black text-white shadow-sm hover:bg-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600" onClick={() => setPanel("history")}>
          <History size={22} aria-hidden="true" /> SSMT Change Log
        </button>
        {member.isAdmin && (
          <button className={cls} onClick={() => setPanel("members")}>
            Manage access
          </button>
        )}
        <button className={cls} onClick={async()=>{if(await guard.canChangePassword())setSetup(true);else setMessage("Save was not confirmed. Your menu is still open; save or download your draft before changing password.");}}>
          Change password
        </button>
        <button
          className={cls}
          onClick={async () => {
            await guard.pause();
          }}
        >
          Sign out
        </button>
        <SsmtPresence member={member} bridge={guard.bridge} panel={panel}/>
      </div>
      {message && <p role="status" className="px-4 py-2 text-sm">{message}</p>}
      {guard.notice&&<p role="status" className="px-4 py-2 text-sm">{guard.notice}</p>}
      {children(member, member.isAdmin ? () => setPanel("members") : undefined,guard.bridge)}
      {panel && <AccountPanel type={panel} onClose={() => setPanel("")} />}
      </div>
      {guard.block&&<SsmtSessionRecovery guard={guard} email={member.email}/>}
    </>
  );
}
function AccountPanel({ type, onClose }) {
  const dialogRef = useSsmtDialog(onClose);
  const [data, setData] = useState([]),
    [message, setMessage] = useState(""),
    [search, setSearch] = useState(""),
    [showRemoved, setShowRemoved] = useState(false),
    [offset, setOffset] = useState(0),
    [busy, setBusy] = useState(false),
    [form, setForm] = useState({
      email: "",
      name: "",
      role: "Chef",
      isAdmin: false,
    });
  const load = async () => {
    try {
      const result = await ssmtRequest(
        type === "history" ? `history&offset=${offset}` : "members",
      );
      setData(result.entries || result.members || []);
    } catch (e) {
      setMessage(e.message);
    }
  };
  // Fetch fixed query separately; action names are encoded by the shared helper.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await (type === "history"
          ? fetch(`/api/ssmt?action=history&offset=${offset}`).then(
              async (r) => {
                const j = await r.json();
                if (!r.ok) throw new Error(j.message);
                return j;
              },
            )
          : ssmtRequest("members"));
        if (active) setData(result.entries || result.members || []);
      } catch (e) {
        if (active) setMessage(e.message);
      }
    })();
    return () => {
      active = false;
    };
  }, [type, offset]);
  async function write(action, body) {
    setBusy(true);
    setMessage("");
    try {
      const result = await ssmtRequest(action, body);
      setMessage(result.message);
      if (type === "members") await load();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  const events = data
    .flatMap((batch) =>
      (batch.events || []).map((event) => ({
        ...event,
        time: batch.created_at,
        actor: batch.actor_name || batch.actor_email,
        actorEmail: batch.actor_email,
        id: `${batch.id}-${event.entityId}`,
      })),
    )
    .filter((event) =>
      JSON.stringify(event).toLowerCase().includes(search.toLowerCase()),
    );
  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={type === "history" ? "SSMT Change Log" : "Manage access"}
      className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/60 p-2 sm:p-4"
    >
      <section className={`mx-auto my-3 max-w-5xl space-y-4 rounded-xl bg-white p-4 text-slate-950 shadow-2xl sm:p-6 ${type === "members" ? "max-h-[90dvh] overflow-y-auto" : ""}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-white py-2">
          <h2 className="text-xl font-black">
            {type === "history" ? "SSMT Change Log" : "Manage access"}
          </h2>
          <button className={cls} onClick={onClose}>
            Close
          </button>
        </div>
        {message && <p role="status" className="sticky top-14 z-10 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm font-bold">{message}</p>}
        {type === "history" ? (
          <>
            <label>
              Filter this page by person, menu/item, action, value, or date
              <input
                className={`${cls} block w-full`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <p className="text-sm">
              Saved changes only. Same-menu ordering and generation clicks are
              excluded. History cannot be edited.
            </p>
            <div className="space-y-2">
              {events.map((e, index) => (
                <details
                  key={`${e.id}-${index}`}
                  className="rounded border p-3"
                >
                  <summary>
                    {new Date(e.time).toLocaleString()} • {e.actor} • {e.action}{" "}
                    • {e.label || e.entityId}
                  </summary>
                  <p className="text-xs">
                    {e.actorEmail} •{" "}
                    {e.menuNames?.join(", ") || e.menuId || e.kind}
                  </p>
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs">
                    {JSON.stringify(
                      e.changes || { before: e.before, after: e.after },
                      null,
                      2,
                    )}
                  </pre>
                </details>
              ))}
            </div>
            <button
              className={cls}
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - 50))}
            >
              Newer
            </button>
            <button
              className={cls}
              disabled={data.length < 50}
              onClick={() => setOffset(offset + 50)}
            >
              Older
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600">Invite someone new, or find an existing person to send a setup/reset email. Removing access preserves their history.</p>
            <details className="rounded-xl border bg-slate-50 p-4">
            <summary className="cursor-pointer font-black">Invite a new person</summary>
            <form
              className="mt-4 grid gap-3 rounded-xl border bg-slate-50 p-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                write("invite", form);
              }}
            >
              <label>
                Email
                <input
                  type="email"
                  required
                  className={`${cls} block w-full`}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </label>
              <label>
                Name
                <input
                  required
                  className={`${cls} block w-full`}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label>
                Work role
                <select
                  className={`${cls} block w-full`}
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  {["Chef", "Experience", "IT"].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={form.isAdmin}
                  onChange={(e) =>
                    setForm({ ...form, isAdmin: e.target.checked })
                  }
                />{" "}
                Admin account management
              </label>
              <button className={cls} disabled={busy}>
                Send invitation
              </button>
            </form>
            </details>
            <div className="flex flex-wrap items-end gap-3 rounded-lg border p-3">
              <label className="min-w-[12rem] flex-1 text-sm font-bold">Find a person<input type="search" className={`${cls} mt-1 block w-full`} value={search} onChange={e=>setSearch(e.target.value)}/></label>
              <label className="text-sm"><input type="checkbox" checked={showRemoved} onChange={e=>setShowRemoved(e.target.checked)}/> Show removed accounts</label>
              <span className="text-sm text-slate-600">{data.filter(m=>m.active).length} active</span>
            </div>
            <div className="space-y-3">
              {data.filter(m=>(showRemoved || m.active) && `${m.display_name} ${m.email}`.toLowerCase().includes(search.toLowerCase())).map((m) => (
                <MemberRow
                  key={`${m.user_id}-${m.work_role}-${m.is_admin}-${m.active}`}
                  member={m}
                  busy={busy}
                  onSave={(body) => write("member", body)}
                  onEmail={() => write("resend", {userId:m.user_id})}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
function MemberRow({ member: m, busy, onSave, onEmail }) {
  const [role, setRole] = useState(m.work_role),
    [admin, setAdmin] = useState(m.is_admin);
  return (
    <div role="group" aria-label={`Account for ${m.email}`} className="grid min-w-0 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2">
      <div className="min-w-0 space-y-1 break-words">
      <strong>{m.display_name || m.email}</strong>
      <span className="block text-sm text-slate-500">
        Last sign-in: {m.last_sign_in_unavailable ? "Unavailable" : m.last_sign_in_at ? new Date(m.last_sign_in_at).toLocaleString() : "Never signed in"}
      </span>
      <span className="block text-sm">
        {m.email} • {m.active ? "Active" : "Removed"}
      </span>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3">
      <span className="w-full text-xs font-black uppercase text-slate-500">Permissions</span>
      <select
        disabled={busy || !m.active}
        aria-label={`Role for ${m.email}`}
        className={cls}
        value={role}
        onChange={(e) => setRole(e.target.value)}
      >
        {["Chef", "Experience", "IT"].map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <label>
        <input
          type="checkbox"
          disabled={busy || !m.active}
          checked={admin}
          onChange={(e) => setAdmin(e.target.checked)}
        />{" "}
        Admin
      </label>
      <button
        className={cls}
        disabled={busy || !m.active}
        onClick={() =>
          onSave({
            userId: m.user_id,
            name: m.display_name,
            role,
            isAdmin: admin,
            active: m.active,
          })
        }
      >
        Save permissions
      </button>
      </div>
      <div className="flex flex-wrap gap-2 border-t pt-3 sm:col-span-2">
      <button className={cls} disabled={busy || !m.active} onClick={onEmail}>Send setup/reset email</button>
      <button
        className={cls}
        disabled={busy}
        onClick={() => {
          if (
            window.confirm(
              `${m.active ? "Remove" : "Restore"} SSMT access for ${m.email}? Their history will remain. No email will be sent.`,
            )
          )
            onSave({
              userId: m.user_id,
              name: m.display_name,
              role: m.work_role,
              isAdmin: m.is_admin,
              active: !m.active,
            });
        }}
      >
        {m.active ? "Remove" : "Restore access"}
      </button>
      </div>
    </div>
  );
}
