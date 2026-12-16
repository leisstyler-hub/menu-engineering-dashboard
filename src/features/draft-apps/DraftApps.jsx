import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Beaker, LockKeyhole, LogIn, ShieldCheck } from "lucide-react";

async function readJson(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) throw Object.assign(new Error(payload.message || "Draft Apps could not complete the request."), { status: response.status });
  return payload;
}

export default function DraftApps({ onBackToPlatform, onOpenProtectThePlate, openProtectThePlateAfterSignIn = false }) {
  const [state, setState] = useState({ loading: true, member: null, apps: [], error: "" });
  const [credentials, setCredentials] = useState({ email: "", password: "" });
  const [signingIn, setSigningIn] = useState(false);

  const loadSession = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: "" }));
    try {
      const payload = await readJson(await fetch("/api/draft-apps?action=session", { credentials: "same-origin" }));
      setState({ loading: false, member: payload.member, apps: payload.apps || [], error: "" });
    } catch (error) {
      setState({ loading: false, member: null, apps: [], error: error.status === 401 ? "" : error.message });
    }
  }, []);

  useEffect(() => { loadSession(); }, [loadSession]);
  useEffect(() => {
    if (openProtectThePlateAfterSignIn && state.member && state.apps.some((app) => app.id === "protectThePlate")) {
      onOpenProtectThePlate();
    }
  }, [openProtectThePlateAfterSignIn, state.member, state.apps, onOpenProtectThePlate]);

  const signIn = async (event) => {
    event.preventDefault();
    setSigningIn(true);
    setState((current) => ({ ...current, error: "" }));
    try {
      await readJson(await fetch("/api/ssmt", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", ...credentials }),
      }));
      setCredentials((current) => ({ ...current, password: "" }));
      await loadSession();
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: error.message }));
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-6 text-white md:px-8">
      <div className="mx-auto max-w-6xl">
        <button type="button" onClick={onBackToPlatform} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-black hover:bg-slate-800">
          <ArrowLeft size={17} /> Platform home
        </button>
        <header className="mt-6 rounded-3xl border border-violet-400/30 bg-gradient-to-br from-slate-900 to-violet-950 p-6 shadow-2xl md:p-9">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.24em] text-violet-300">Restricted preview workspace</p>
              <h1 className="mt-2 text-4xl font-black">Draft Apps</h1>
              <p className="mt-3 max-w-2xl font-semibold leading-7 text-slate-300">Unreleased Culinary Platform experiences for named internal reviewers. Access uses the same verified account and password as SSMT.</p>
            </div>
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl border border-violet-300/40 bg-violet-400/10 text-violet-200"><LockKeyhole size={36} /></div>
          </div>
        </header>

        {state.loading ? <p className="mt-8 text-center font-bold text-slate-300">Checking draft access…</p> : state.member ? (
          <section className="mt-6">
            <div className="mb-4 flex items-center gap-2 text-sm font-bold text-emerald-300"><ShieldCheck size={18} /> Signed in as {state.member.name}</div>
            <div className="grid gap-4 md:grid-cols-2">
              {state.apps.map((app) => (
                <button key={app.id} type="button" onClick={app.id === "protectThePlate" ? onOpenProtectThePlate : undefined} className="group rounded-3xl border border-slate-700 bg-slate-900 p-6 text-left shadow-xl transition hover:-translate-y-1 hover:border-cyan-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-400/40">
                  <div className="flex items-start justify-between gap-4">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-400/10 text-cyan-300"><Beaker size={25} /></span>
                    <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-amber-200">{app.status}</span>
                  </div>
                  <h2 className="mt-5 text-2xl font-black">{app.title}</h2>
                  <p className="mt-2 font-semibold leading-6 text-slate-400">{app.description}</p>
                  <span className="mt-5 inline-flex items-center gap-2 font-black text-cyan-300 group-hover:text-cyan-200">Open authorized preview <span aria-hidden="true">→</span></span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <form onSubmit={signIn} className="mx-auto mt-8 max-w-lg rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-2xl md:p-8">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-400/10 text-violet-300"><LogIn size={22} /></span><div><p className="text-xs font-black uppercase tracking-[0.16em] text-violet-300">SSMT account</p><h2 className="text-2xl font-black">Sign in to Draft Apps</h2></div></div>
            <label className="mt-6 block text-sm font-black" htmlFor="draft-email">Email</label>
            <input id="draft-email" type="email" autoComplete="username" required value={credentials.email} onChange={(event) => setCredentials((current) => ({ ...current, email: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-600 bg-slate-950 px-4 py-3 font-semibold outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30" />
            <label className="mt-4 block text-sm font-black" htmlFor="draft-password">Password</label>
            <input id="draft-password" type="password" autoComplete="current-password" required value={credentials.password} onChange={(event) => setCredentials((current) => ({ ...current, password: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-600 bg-slate-950 px-4 py-3 font-semibold outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30" />
            {state.error && <p role="alert" className="mt-4 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm font-bold text-rose-200">{state.error}</p>}
            <button disabled={signingIn} className="mt-6 w-full rounded-xl bg-violet-500 px-5 py-3 font-black text-white hover:bg-violet-400 disabled:cursor-wait disabled:opacity-60">{signingIn ? "Signing in…" : "Sign in"}</button>
          </form>
        )}
      </div>
    </main>
  );
}

