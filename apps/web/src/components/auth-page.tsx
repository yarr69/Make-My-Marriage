"use client";

import Link from "next/link";
import { ArrowLeft, Check, Heart, LockKeyhole, Sparkles } from "lucide-react";
import { SignIn, SignUp, useAuth } from "@clerk/nextjs";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ClientShell } from "./client-shell";

export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const t = useTranslations("auth");
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return <ClientShell><main className="content auth-content"><section className="auth-unavailable"><span className="auth-icon"><LockKeyhole size={22} /></span><h1 className="serif">{t("setupTitle")}</h1><p className="subtle">{t("setupCopy")}</p></section></main></ClientShell>;
  }
  return <ConfiguredAuthPage mode={mode} />;
}

function ConfiguredAuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const locale = useLocale();
  const signInUrl = `/${locale}/sign-in`;
  const signUpUrl = `/${locale}/sign-up`;
  const dashboardUrl = `/${locale}/dashboard`;
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const t = useTranslations("auth");
  const signingIn = mode === "sign-in";

  useEffect(() => {
    if (isLoaded && isSignedIn) router.replace(dashboardUrl);
  }, [dashboardUrl, isLoaded, isSignedIn, router]);

  return <ClientShell><main className="content auth-content">
    <div className="auth-breadcrumb"><Link href={`/${locale}`}><ArrowLeft size={15} /> {t("backHome")}</Link><span>/{locale}/{mode}</span></div>
    <div className="auth-layout">
      <aside className="auth-story">
        <span className="auth-story-kicker"><Sparkles size={14} /> {t("storyKicker")}</span>
        <div className="auth-story-copy">
          <p className="auth-overline">{t("storyEyebrow")}</p>
          <h2 className="serif">{t("storyTitle")}</h2>
          <p>{t("storyCopy")}</p>
        </div>
        <div className="auth-keepsake" aria-hidden="true">
          <span className="auth-keepsake-orbit auth-keepsake-orbit-one" />
          <span className="auth-keepsake-orbit auth-keepsake-orbit-two" />
          <span className="auth-keepsake-sparkle auth-keepsake-sparkle-one">✦</span>
          <span className="auth-keepsake-sparkle auth-keepsake-sparkle-two">✧</span>
          <div className="auth-keepsake-card"><span className="auth-keepsake-label">{t("keepsakeLabel")}</span><div className="auth-keepsake-names">You <i>&</i> me</div><div className="auth-keepsake-rule"><Heart size={13} fill="currentColor" /></div><span className="auth-keepsake-foot">{t("keepsakeFoot")}</span></div>
        </div>
        <ul className="auth-benefits"><li><Check size={15} /> {t("benefitEvents")}</li><li><Check size={15} /> {t("benefitGuests")}</li><li><Check size={15} /> {t("benefitPartner")}</li></ul>
      </aside>

      <section className="auth-form-panel">
        <div className="auth-form-heading"><span className="auth-form-mark"><Heart size={16} fill="currentColor" /></span><p className="eyebrow">{t("signInKicker")}</p>
          <h1 className="serif">{signingIn ? t("signInTitle") : t("signUpTitle")}</h1>
          <p className="subtle">{signingIn ? t("signInCopy") : t("signUpCopy")}</p>
        </div>
        {isLoaded && isSignedIn ? <div className="auth-opening" role="status"><span className="auth-spinner" /> {t("opening")}</div> : <div className="auth-clerk">
          {signingIn
            ? <SignIn routing="path" path={signInUrl} signUpUrl={signUpUrl} forceRedirectUrl={dashboardUrl} />
            : <SignUp routing="path" path={signUpUrl} signInUrl={signInUrl} forceRedirectUrl={dashboardUrl} />}
        </div>}
        <div className="auth-assurance"><LockKeyhole size={14} /><span>{t("privacy")}</span></div>
      </section>
    </div>
    <p className="auth-page-foot">{t("authFoot")} <Heart size={12} fill="currentColor" /></p>
  </main></ClientShell>;
}
