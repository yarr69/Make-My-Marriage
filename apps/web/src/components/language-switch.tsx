"use client";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
export function LanguageSwitch() {
  const locale = useLocale(); const t = useTranslations("app"); const router = useRouter(); const pathname = usePathname();
  return <label className="top-actions"><span className="subtle" style={{ fontSize: 12 }}>{t("language")}</span><select className="select" aria-label={t("language")} value={locale} onChange={(event) => { const parts = pathname.split("/"); parts[1] = event.target.value; router.push(parts.join("/")); }}><option value="en">English</option><option value="hi">हिंदी</option></select></label>;
}
