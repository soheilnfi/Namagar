"use client";
import { createContext, useContext } from "react";
import { LANG_COOKIE, tr, type Lang } from "@/lib/i18n";
const Ctx = createContext<Lang>("fa");
export const LangProvider = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
export const useLang = () => useContext(Ctx);
export function useT() { const l = useContext(Ctx); return (s: string) => tr(l, s); }
/** فا / EN switch: stores the choice for a year and reloads so server text follows. */
export function LangSwitch({ className = "" }: { className?: string }) {
  const l = useContext(Ctx);
  const set = (v: Lang) => { document.cookie = `${LANG_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`; location.reload(); };
  return <button type="button" className={`lang-sw ${className}`} onClick={() => set(l === "fa" ? "en" : "fa")} aria-label={l === "fa" ? "English" : "فارسی"} title={l === "fa" ? "English" : "فارسی"}>{l === "fa" ? "EN" : "فا"}</button>;
}
