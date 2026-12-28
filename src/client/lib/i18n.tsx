import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Locale } from "../../shared/i18n";

export type { Locale };

export const LOCALE_STORAGE_KEY = "karatku:locale:v1";

export interface I18nContextValue {
  locale: Locale;
  isEn: boolean;
  setLocale: (next: Locale) => void;
  pick: <T>(idValue: T, enValue: T) => T;
}

const DEFAULT_I18N_VALUE: I18nContextValue = {
  locale: "id",
  isEn: false,
  setLocale: () => {},
  pick: (idValue) => idValue,
};

const I18nContext = createContext<I18nContextValue>(DEFAULT_I18N_VALUE);

export function readStoredLocale(): Locale {
  if (typeof window === "undefined") return "id";
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return raw === "en" ? "en" : "id";
  } catch {
    return "id";
  }
}

export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(
    () => initialLocale ?? readStoredLocale(),
  );

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore private-browsing storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = locale;
    document.title =
      locale === "en"
        ? "Karatku — Private Gold Vault"
        : "Karatku — Brankas Emas Privat";
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      isEn: locale === "en",
      setLocale,
      pick: (idValue, enValue) => (locale === "en" ? enValue : idValue),
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function LanguageTogglePill({ className = "" }: { className?: string }) {
  const { locale, setLocale } = useI18n();
  const nextLocale: Locale = locale === "id" ? "en" : "id";

  return (
    <button
      type="button"
      onClick={() => setLocale(nextLocale)}
      aria-label={
        locale === "id" ? "Switch language to English" : "Ganti bahasa ke Indonesia"
      }
      className={`ios-press inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full bg-[var(--well)] p-0.5 text-[11px] font-semibold ${className}`}
    >
      <span
        className={`rounded-full px-2 py-1 leading-none transition-colors ${
          locale === "id"
            ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
            : "text-[var(--ink-muted)]"
        }`}
      >
        ID
      </span>
      <span
        className={`rounded-full px-2 py-1 leading-none transition-colors ${
          locale === "en"
            ? "bg-[var(--surface)] text-[var(--ink)] shadow-xs"
            : "text-[var(--ink-muted)]"
        }`}
      >
        EN
      </span>
    </button>
  );
}
