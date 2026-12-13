// The app speaks English and French; each person picks theirs (the EN / FR switch in the menu bar
// and in Settings). Text is written in both languages where it's used:
//
//   const t = await getT();         // a server component, a server action (@/lib/i18n-server)
//   const t = useT();               // a client component (@/components/i18n)
//   t("New client", "Nouveau client")
//   t(STATUS.label)                 // a pair kept in a shared constant: l("Draft", "Brouillon")
//   t.lang === "fr"                 // for JSX that differs by more than a string
//
// Shared by the server and the browser.

export const LANGS = ["en", "fr"] as const;
export type Lang = (typeof LANGS)[number];

// Where the choice is kept: a cookie (every request reads it) and the person's preferences.
export const LANG_COOKIE = "lang";

// A text in both languages, for constants shared by several screens.
export type L = { en: string; fr: string };
export const l = (en: string, fr: string): L => ({ en, fr });

export type T = {
  (en: string, fr: string): string;
  (text: L): string;
  lang: Lang;
};

export function translator(lang: Lang): T {
  const t = ((a: string | L, b?: string) => (typeof a === "string" ? (lang === "fr" && b !== undefined ? b : a) : a[lang] ?? a.en)) as T;
  t.lang = lang;
  return t;
}

export const isLang = (v: unknown): v is Lang => v === "en" || v === "fr";

// The first of the two a browser asks for (Accept-Language), English when it asks for neither.
export function langFromHeader(accept: string | null | undefined): Lang {
  for (const part of (accept ?? "").split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (code === "fr" || code === "en") return code;
  }
  return "en";
}

// For dates and numbers (Intl): Québec French, or English.
export const localeOf = (lang: Lang) => (lang === "fr" ? "fr-CA" : "en-US");

// "1 video" / "3 videos": French counts 0 and 1 as one.
export const plural = (lang: Lang, n: number, one: L, many: L) => (lang === "fr" ? (n <= 1 ? one.fr : many.fr) : n === 1 ? one.en : many.en);
