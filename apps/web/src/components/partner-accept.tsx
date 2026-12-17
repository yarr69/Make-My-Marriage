"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, CircleAlert, Heart, Mail, ShieldCheck } from "lucide-react";
import { SignIn, SignUp, useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { api, body } from "@/lib/api";
import { ClientShell } from "./client-shell";

const INVITATION_TOKEN_STORAGE_KEY = "partner-invitation-token";

function Content() {
  const search = useSearchParams();
  const locale = useLocale();
  const t = useTranslations("auth");
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [tokenReady, setTokenReady] = useState(false);
  const attemptedToken = useRef("");

  useEffect(() => {
    const fragmentToken = new URLSearchParams(window.location.hash.slice(1)).get("token");
    const token = search.get("token") ?? fragmentToken;
    if (token) {
      // Clerk's hash router can replace the fragment during verification. Keep
      // the private invite token in this tab so it survives that flow/reload.
      sessionStorage.setItem(INVITATION_TOKEN_STORAGE_KEY, token);
      attemptedToken.current = token;
    } else {
      attemptedToken.current = sessionStorage.getItem(INVITATION_TOKEN_STORAGE_KEY) ?? "";
    }
    setTokenReady(true);
  }, [search]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !tokenReady) return;
    const token = search.get("token") ?? attemptedToken.current;
    if (!token) {
      setError(t("inviteMissing"));
      return;
    }
    if (attemptedToken.current === token && error) return;
    attemptedToken.current = token;
    setAccepting(true);
    void getToken()
      .then((session) => api<{ data: { name: string } }>("/partner-access/accept", { method: "POST", body: body({ token }) }, session))
      .then((result) => {
        setMessage(`You joined ${result.data.name}.`);
        sessionStorage.removeItem(INVITATION_TOKEN_STORAGE_KEY);
        window.history.replaceState({}, "", window.location.pathname);
      })
      .catch((e) => setError(e instanceof Error ? e.message : t("unableAccept")))
      .finally(() => setAccepting(false));
  }, [error, getToken, isLoaded, isSignedIn, search, t, tokenReady]);

  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <main className="content auth-content"><section className="auth-unavailable"><span className="auth-icon"><ShieldCheck size={22} /></span><h1 className="serif">{t("setupTitle")}</h1><p className="subtle">{t("partnerNotConfigured")}</p></section></main>;
  }

  return <main className="content auth-content partner-auth-content">
    <section className="partner-auth-card">
      {message ? <div className="partner-success-state">
        <span className="partner-state-icon partner-state-icon-success"><CheckCircle2 size={26} /></span>
        <p className="auth-overline">{t("partnerSuccessKicker")}</p>
        <h1 className="serif">{t("partnerSuccessTitle")}</h1>
        <p className="subtle">{message}</p>
        <a className="button partner-open-button" href={`/${locale}/dashboard`}>{t("openWorkspace")} <Check size={16} /></a>
      </div> : <>
        <div className="partner-heading">
          <span className="partner-invite-chip"><Mail size={14} /> {t("partnerChip")}</span>
          <p className="auth-overline">{t("partnerKicker")}</p>
          <h1 className="serif">{t("partnerTitle")}</h1>
          <p className="subtle">{t("partnerCopy")}</p>
        </div>

        <div className="partner-email-notice"><span className="partner-email-icon"><ShieldCheck size={18} /></span><p>{t("partnerEmailNotice")}</p></div>

        {error && <div className="partner-error-state" role="alert"><CircleAlert size={19} /><div><strong>{t("partnerErrorTitle")}</strong><p>{error}</p></div></div>}

        {!isSignedIn && <>
          <div className="partner-auth-tabs" role="tablist" aria-label={t("partnerTabsLabel")}>
            <button type="button" role="tab" aria-selected={creatingAccount} className={creatingAccount ? "selected" : ""} onClick={() => setCreatingAccount(true)}>{t("createAccount")}</button>
            <button type="button" role="tab" aria-selected={!creatingAccount} className={!creatingAccount ? "selected" : ""} onClick={() => setCreatingAccount(false)}>{t("alreadyAccount")}</button>
          </div>
          <p className="partner-auth-helper">{creatingAccount ? t("partnerCreateCopy") : t("partnerSignInCopy")}</p>
          <div className="auth-clerk partner-clerk">
            {!tokenReady ? <div className="auth-opening" role="status"><span className="auth-spinner" /> {t("partnerPrepare")}</div>
              : creatingAccount ? <SignUp routing="hash" forceRedirectUrl={`/${locale}/partner`} />
                : <SignIn routing="hash" forceRedirectUrl={`/${locale}/partner`} />}
          </div>
        </>}

        {isSignedIn && accepting && <div className="partner-accepting" role="status"><span className="auth-spinner" /><span>{t("partnerAccepting")}</span></div>}
        <div className="partner-privacy"><ShieldCheck size={15} /><span>{t("partnerPrivacy")}</span></div>
      </>}
    </section>
    {!message && <p className="auth-page-foot">{t("authFoot")} <Heart size={12} fill="currentColor" /></p>}
  </main>;
}

export function PartnerAccept() {
  return <ClientShell><Suspense fallback={<InvitationLoading />}><Content /></Suspense></ClientShell>;
}

function InvitationLoading() {
  const t = useTranslations("auth");
  return <main className="content auth-content"><div className="auth-opening"><span className="auth-spinner" /> {t("loadingInvitation")}</div></main>;
}
