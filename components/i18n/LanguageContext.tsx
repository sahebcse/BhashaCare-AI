"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { LANG_STORAGE_KEY, LANGS, t, type LangCode } from "@/lib/i18n";

interface I18nCtx {
  lang: LangCode;
  setLang: (l: LangCode) => void;
  /** Translate a UI key, falling back to English then the key itself. */
  tr: (key: string) => string;
}

const Ctx = createContext<I18nCtx>({
  lang: "en",
  setLang: () => {},
  tr: (k) => t("en", k),
});

function initialLang(): LangCode {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && (LANGS as readonly { code: string }[]).some((l) => l.code === saved)) {
      return saved as LangCode;
    }
  } catch {
    /* private mode — default English */
  }
  return "en";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<LangCode>("en");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // localStorage is client-only: post-hydration sync is the correct pattern here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLangState(initialLang());
    setReady(true);
  }, []);

  const setLang = useCallback((l: LangCode) => {
    setLangState(l);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);

  const tr = useCallback((key: string) => t(lang, key), [lang]);

  const value = useMemo(() => ({ lang, setLang, tr }), [lang, setLang, tr]);
  if (!ready) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  return useContext(Ctx);
}
