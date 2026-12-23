"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo } from "react";
import { ApiError } from "@/lib/api";
import type { Locale } from "./locales";
import { UI, type UiKey } from "./ui";

interface Value { locale: Locale; t: (k: UiKey) => string; setLocale: (l: Locale) => void; errorText: (e: unknown) => string }
const Ctx = createContext<Value | null>(null);

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const router = useRouter();
  const setLocale = useCallback((l: Locale) => {
    document.cookie = `asa_locale=${l}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [router]);
  const value = useMemo<Value>(() => {
    const t = (k: UiKey) => UI[locale][k];
    return {
      locale, t, setLocale,
      // Le serveur répond en français ; dans une autre langue, on affiche un message général traduit.
      errorText: (e) => {
        if (locale === "fr" && e instanceof Error) return e.message;
        const code = e instanceof ApiError ? e.code : "";
        return t(code === "rate_limited" ? "err_rate" : code === "offline" ? "err_offline" : code === "not_found" ? "err_not_found" : "err_generic");
      },
    };
  }, [locale, setLocale]);
  return <Ctx value={value}>{children}</Ctx>;
}
export function useUi() {
  const v = useContext(Ctx);
  if (!v) throw new Error("LocaleProvider manquant");
  return v;
}
