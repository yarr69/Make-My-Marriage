import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Heart, Sparkles, Users, Wallet } from "lucide-react";
import { LanguageSwitch } from "./language-switch";

export async function MarketingHome({ locale }: { locale: string }) {
  const t = await getTranslations("marketing");
  const signInHref = `/${locale}/sign-in`;
  const signUpHref = `/${locale}/sign-up`;

  return (
    <div className="marketing-page">
      <header className="marketing-header">
        <Link href={`/${locale}`} className="marketing-brand" aria-label={t("brand")}>
          <span className="marketing-brand-mark"><Heart size={18} fill="currentColor" strokeWidth={1.8} /></span>
          <span>{t("brand")}</span>
        </Link>
        <nav className="marketing-nav-links" aria-label={t("mainNavigation")}>
          <a href="#features">{t("featuresNav")}</a>
          <a href="#how-it-works">{t("howNav")}</a>
        </nav>
        <div className="marketing-header-actions">
          <LanguageSwitch />
          <Link className="marketing-sign-in" href={signInHref}>{t("signIn")}</Link>
          <Link className="marketing-button marketing-button-small" href={signUpHref}>
            {t("startPlanning")} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main>
        <section className="marketing-hero">
          <div className="marketing-hero-copy">
            <div className="marketing-kicker"><Sparkles size={15} aria-hidden="true" /> {t("heroKicker")}</div>
            <h1>{t("heroTitle")}</h1>
            <p className="marketing-hero-description">{t("heroDescription")}</p>
            <div className="marketing-hero-actions">
              <Link className="marketing-button" href={signUpHref}>{t("startPlanning")} <ArrowRight size={17} aria-hidden="true" /></Link>
              <a className="marketing-button-secondary" href="#features">{t("exploreFeatures")}</a>
            </div>
            <div className="marketing-reassurance"><span className="marketing-check"><Check size={13} aria-hidden="true" /></span>{t("reassurance")}</div>
          </div>

          <div className="marketing-hero-art" role="img" aria-label={t("previewLabel")}>
            <div className="marketing-orbit marketing-orbit-one" />
            <div className="marketing-orbit marketing-orbit-two" />
            <div className="marketing-sparkle marketing-sparkle-one" aria-hidden="true">✳</div>
            <div className="marketing-sparkle marketing-sparkle-two" aria-hidden="true">✦</div>
            <div className="marketing-preview-card">
              <div className="marketing-preview-topline">
                <div className="marketing-preview-logo"><Heart size={14} fill="currentColor" aria-hidden="true" /> {t("brand")}</div>
                <span className="marketing-preview-avatar">A</span>
              </div>
              <div className="marketing-preview-welcome">{t("previewGreeting")}</div>
              <div className="marketing-preview-names">Aanya <span>&amp;</span> Dev</div>
              <div className="marketing-preview-date"><CalendarDays size={15} aria-hidden="true" /> {t("previewDate")}</div>
              <div className="marketing-preview-countdown"><span>{t("previewCountdown")}</span><strong>05</strong><span>{t("daysLeft")}</span></div>
              <div className="marketing-preview-divider" />
              <div className="marketing-preview-section-title">{t("previewEvents")}</div>
              <div className="marketing-preview-event">
                <span className="marketing-event-icon"><Sparkles size={15} aria-hidden="true" /></span>
                <span><strong>{t("previewEventOne")}</strong><small>{t("previewEventOneDate")}</small></span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </div>
              <div className="marketing-preview-event">
                <span className="marketing-event-icon marketing-event-icon-sage"><Heart size={15} aria-hidden="true" /></span>
                <span><strong>{t("previewEventTwo")}</strong><small>{t("previewEventTwoDate")}</small></span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </div>
              <div className="marketing-preview-bottom">
                <span><Users size={15} aria-hidden="true" /> {t("previewGuestCount")}</span>
                <span><Wallet size={15} aria-hidden="true" /> {t("previewBudget")}</span>
              </div>
            </div>
            <div className="marketing-floating-note"><span className="marketing-floating-heart"><Heart size={15} fill="currentColor" aria-hidden="true" /></span><span><strong>{t("previewNoteTitle")}</strong><small>{t("previewNoteSubtitle")}</small></span></div>
            <div className="marketing-flower marketing-flower-top" aria-hidden="true">✿</div>
            <div className="marketing-flower marketing-flower-bottom" aria-hidden="true">✿</div>
          </div>
        </section>

        <section className="marketing-intro" id="features">
          <p className="marketing-eyebrow">{t("featuresEyebrow")}</p>
          <h2>{t("featuresTitle")}</h2>
          <p className="marketing-section-description">{t("featuresDescription")}</p>
          <div className="marketing-feature-grid">
            <article className="marketing-feature-card">
              <span className="marketing-feature-icon"><CalendarDays size={20} aria-hidden="true" /></span>
              <h3>{t("featureOneTitle")}</h3><p>{t("featureOneDescription")}</p>
            </article>
            <article className="marketing-feature-card">
              <span className="marketing-feature-icon marketing-feature-icon-rose"><Users size={20} aria-hidden="true" /></span>
              <h3>{t("featureTwoTitle")}</h3><p>{t("featureTwoDescription")}</p>
            </article>
            <article className="marketing-feature-card">
              <span className="marketing-feature-icon marketing-feature-icon-sage"><Wallet size={20} aria-hidden="true" /></span>
              <h3>{t("featureThreeTitle")}</h3><p>{t("featureThreeDescription")}</p>
            </article>
          </div>
        </section>

        <section className="marketing-how" id="how-it-works">
          <div className="marketing-how-heading">
            <p className="marketing-eyebrow">{t("howEyebrow")}</p>
            <h2>{t("howTitle")}</h2>
            <p className="marketing-section-description">{t("howDescription")}</p>
          </div>
          <div className="marketing-steps">
            <article><span>01</span><div><h3>{t("stepOneTitle")}</h3><p>{t("stepOneDescription")}</p></div></article>
            <article><span>02</span><div><h3>{t("stepTwoTitle")}</h3><p>{t("stepTwoDescription")}</p></div></article>
            <article><span>03</span><div><h3>{t("stepThreeTitle")}</h3><p>{t("stepThreeDescription")}</p></div></article>
          </div>
        </section>

        <section className="marketing-final-cta">
          <div className="marketing-cta-ornament">✿</div>
          <p className="marketing-eyebrow">{t("ctaEyebrow")}</p>
          <h2>{t("ctaTitle")}</h2>
          <p>{t("ctaDescription")}</p>
          <Link className="marketing-button marketing-button-light" href={signUpHref}>{t("startPlanning")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </section>
      </main>

      <footer className="marketing-footer">
        <Link href={`/${locale}`} className="marketing-brand"><span className="marketing-brand-mark"><Heart size={16} fill="currentColor" aria-hidden="true" /></span>{t("brand")}</Link>
        <span>{t("footerText")}</span>
        <Link href={signInHref}>{t("signIn")}</Link>
      </footer>
    </div>
  );
}
