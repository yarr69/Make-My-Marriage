"use client";
import { useTranslations } from "next-intl";
import { LanguageSwitch } from "./language-switch";
export function ClientShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("app");
  return <div className="shell"><header className="topbar"><a href="/" className="brand"><span className="brand-mark">♥</span>{t("title")}</a><div className="top-actions"><LanguageSwitch /></div></header>{children}</div>;
}
