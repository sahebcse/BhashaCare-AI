"use client";

import { LANGS } from "@/lib/i18n";
import { useI18n } from "./LanguageContext";

/** 6-language switcher — persists to localStorage, works offline. */
export function LanguageSwitcher() {
  const { lang, setLang, tr } = useI18n();
  return (
    <label className="flex items-center gap-1 text-sm text-slate-600">
      <span lang="en">🌐</span>
      <span className="sr-only">{tr("lang.label")}</span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as typeof lang)}
        aria-label={tr("lang.label")}
        className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-teal-900"
      >
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
