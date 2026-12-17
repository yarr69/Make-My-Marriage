"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { SignIn, SignUp, useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { api, body } from "@/lib/api";
import { ClientShell } from "./client-shell";

const TOKEN_KEY = "workspace-invitation-token";

function Content() {
  const search = useSearchParams();
  const locale = useLocale();
  const t = useTranslations("auth");
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [ready, setReady] = useState(false);
  const [createAccount, setCreateAccount] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState("");
  const [accepting, setAccepting] = useState(false);
  const tokenRef = useRef("");
  const attemptedToken = useRef("");

  useEffect(() => {
    const token = search.get("token") ?? new URLSearchParams(window.location.hash.slice(1)).get("token");
    if (token) { sessionStorage.setItem(TOKEN_KEY, token); tokenRef.current = token; }
    else tokenRef.current = sessionStorage.getItem(TOKEN_KEY) ?? "";
    setReady(true);
  }, [search]);

  useEffect(() => {
    if (!ready || !isLoaded || !isSignedIn || !tokenRef.current || accepting || joined || attemptedToken.current === tokenRef.current) return;
    attemptedToken.current = tokenRef.current;
    setAccepting(true); setError("");
    void getToken().then((session) => api<{ data: { name: string; role: string } }>("/workspace-access/accept", { method: "POST", body: body({ token: tokenRef.current }) }, session))
      .then((result) => { setJoined(t("teamInviteJoined", { workspace: result.data.name, role: t(result.data.role === "admin" ? "teamRoleAdmin" : "teamRoleManager") })); sessionStorage.removeItem(TOKEN_KEY); window.history.replaceState({}, "", window.location.pathname); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : t("teamInviteAcceptError")))
      .finally(() => setAccepting(false));
  }, [accepting, getToken, isLoaded, isSignedIn, joined, ready, t]);

  return <main className="content auth-content"><section className="partner-auth-card">
    {joined ? <div className="partner-success-state"><span className="partner-state-icon partner-state-icon-success"><CheckCircle2 size={26} /></span><p className="auth-overline">{t("teamInviteKicker")}</p><h1 className="serif">{t("teamInviteSuccess")}</h1><p className="subtle">{joined}</p><a className="button partner-open-button" href={`/${locale}/dashboard`}>{t("openWorkspace")}</a></div> : <>
      <div className="partner-heading"><span className="partner-invite-chip"><ShieldCheck size={14} /> {t("teamInviteKicker")}</span><p className="auth-overline">{t("partnerKicker")}</p><h1 className="serif">{t("teamInviteTitle")}</h1><p className="subtle">{t("teamInviteCopy")}</p></div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {accepting && <div className="auth-opening" role="status"><span className="auth-spinner" /> {t("teamInviteAccepting")}</div>}
      {!isSignedIn && ready && tokenRef.current && <><div className="partner-auth-tabs" role="tablist"><button type="button" role="tab" aria-selected={!createAccount} className={!createAccount ? "selected" : ""} onClick={() => setCreateAccount(false)}>{t("alreadyAccount")}</button><button type="button" role="tab" aria-selected={createAccount} className={createAccount ? "selected" : ""} onClick={() => setCreateAccount(true)}>{t("createAccount")}</button></div><div className="auth-clerk partner-clerk">{createAccount ? <SignUp routing="hash" forceRedirectUrl={`/${locale}/team-invite`} /> : <SignIn routing="hash" forceRedirectUrl={`/${locale}/team-invite`} />}</div></>}
      {ready && !tokenRef.current && <div className="notice error" role="alert">{t("inviteMissing")}</div>}
    </>}
  </section></main>;
}

export function TeamInvitationAccept() {
  return <ClientShell><Suspense fallback={<main className="content auth-content"><div className="auth-opening">Loading invitation…</div></main>}><Content /></Suspense></ClientShell>;
}
