import type { Metadata } from "next";
import { brandText } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { COPY, type Locale } from "@/lib/lead-quiz";
import { SetupFrame } from "@/components/setup/setup-frame";
import { PlanQuiz } from "./quiz";
import { getLang } from "@/lib/i18n-server";

export const instant = false;

type Query = Promise<{ lang?: string; from?: string; utm_source?: string }>;

// The language asked for in the link (?lang=fr), else the visitor's (their EN / FR choice, else
// their browser's).
async function quizLocale(searchParams: Query): Promise<Locale> {
  const { lang } = await searchParams;
  if (lang === "fr" || lang === "en") return lang;
  return getLang();
}

export async function generateMetadata({ searchParams }: { searchParams: Query }): Promise<Metadata> {
  const [brand, locale] = await Promise.all([getBrand(), quizLocale(searchParams)]);
  return {
    title: { absolute: `${COPY.title[locale]} · ${brand.studio}` },
    description: brandText(COPY.lead[locale], brand),
    robots: { index: false, follow: false },
  };
}

// The studio's quiz, open to anyone with the link: ten taps about a business, then its growth
// map (its level, what brakes it, its next three moves). The studio gets the lead, scored
// against its packs (@/lib/lead-quiz, @/app/actions/leads); sales follow it up in the Sales app.
export default async function PlanPage({ searchParams }: { searchParams: Query }) {
  const [brand, locale, query] = await Promise.all([getBrand(), quizLocale(searchParams), searchParams]);
  // Where the link was opened from, when its address says so (?from=instagram).
  const source = (query.from ?? query.utm_source ?? "").slice(0, 40);
  return (
    <SetupFrame wide language={false}>
      <PlanQuiz studio={brand.studio} initialLocale={locale} source={source} />
    </SetupFrame>
  );
}
