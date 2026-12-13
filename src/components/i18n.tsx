"use client";

import { createContext, use, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { translator, type Lang } from "@/lib/i18n";
import { setLanguage } from "@/app/actions/language";
import { cx } from "@/components/ui";

// The language of the page, from the root layout (@/lib/i18n-server getLang).
const LangContext = createContext<Lang>("en");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext value={lang}>{children}</LangContext>;
}

export const useLang = () => use(LangContext);

// t("English", "Français") in a client component.
export function useT() {
  const lang = useLang();
  return useMemo(() => translator(lang), [lang]);
}

// EN | FR: switches the whole app at once and remembers the choice.
export function LanguageSwitch({ className, size = "md" }: { className?: string; size?: "sm" | "md" }) {
  const lang = useLang();
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (next: Lang) => {
    if (next === lang || pending) return;
    start(async () => {
      await setLanguage(next);
      router.refresh();
    });
  };
  return (
    <div
      role="radiogroup"
      aria-label={lang === "fr" ? "Langue" : "Language"}
      className={cx("lang-switch inline-flex items-center rounded-full p-0.5", pending && "opacity-60", className)}
    >
      {(["en", "fr"] as const).map((code) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={lang === code}
          title={code === "en" ? "English" : "Français"}
          aria-label={code === "en" ? "English" : "Français"}
          onClick={() => choose(code)}
          className={cx(
            "rounded-full font-semibold tracking-wide uppercase",
            size === "sm" ? "h-6 px-2 text-[10.5px]" : "h-7 px-3 text-[11.5px]",
            lang === code ? "lang-on" : "text-muted hover:text-ink",
          )}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
