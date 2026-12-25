import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, PhoneCall } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/invites";
import { formatMoney } from "@/lib/onboarding";
import { ENGINE, LEAD_STATUS, LEVELS, TIER_LABEL, brakeOf, levelOf, optionLabel, readAnswers, type Tier } from "@/lib/lead-quiz";
import { Avatar, Badge, Card, CardHeader, EmptyState, PageHeader, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { QuizLink } from "./tools";
import { originOf } from "@/lib/crm/origin";
import { getT } from "@/lib/i18n-server";
import { l, type L } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Sales", "Ventes") };
}

const TIER_TONE: Record<Tier, "success" | "warning" | "neutral"> = { qualified: "success", possible: "warning", not_yet: "neutral" };
const STATUS_TONE: Record<string, "accent" | "warning" | "success" | "neutral"> = { new: "accent", contacted: "warning", call_booked: "warning", quote: "warning", won: "success", lost: "neutral", unqualified: "neutral" };
const CALL_TIME: Record<string, L> = { morning: l("in the morning", "le matin"), afternoon: l("in the afternoon", "l'après-midi"), evening: l("in the evening", "le soir") };

const FILTERS = [
  { key: "all", label: l("All", "Tous") },
  { key: "qualified", label: l("Qualified", "Qualifiés") },
  { key: "possible", label: l("Possible", "Possibles") },
  { key: "not_yet", label: l("Not yet", "Pas encore") },
  { key: "call", label: l("Want a call", "Veulent un appel") },
] as const;

// The Sales app: the studio's quiz (/plan) and the leads it brings in, each with its level, its
// brake and a score worked out against the studio's packs. Sales open a lead to follow it up
// and to start its onboarding.
export default async function SalesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const t = await getT();
  await requireRole("admin", "seller");
  const { show = "all" } = await searchParams;
  const supabase = await createClient();
  const [{ data: leads }, { data: packs }, { data: settings }, origin] = await Promise.all([
    supabase.from("leads").select("id, first_name, business, score, tier, status, wants_call, call_time, answers, source, created_at").order("created_at", { ascending: false }).limit(400),
    supabase.from("packs").select("name, price_cents, billing").eq("active", true).eq("billing", "monthly").order("price_cents").limit(1),
    supabase.from("studio_settings").select("currency").maybeSingle(),
    siteOrigin(),
  ]);
  const all = leads ?? [];
  const open = (l: { status: string }) => l.status === "new" || l.status === "contacted";
  // Only the quiz gives a score: whoever came from an ad, a text or a booking has none to show.
  const fromQuiz = (l: { answers: unknown }) => !!l.answers && typeof l.answers === "object" && Object.keys(l.answers).length > 0;
  const shown = all.filter((l) => (show === "all" ? true : show === "call" ? l.wants_call && open(l) : fromQuiz(l) && l.tier === show));
  const count = (key: string) => (key === "all" ? all.length : key === "call" ? all.filter((l) => l.wants_call && open(l)).length : all.filter((l) => fromQuiz(l) && l.tier === key).length);
  const entry = packs?.[0] ?? null;
  const answer = (l: { answers: unknown }, id: "revenue" | "invest" | "start") => optionLabel(id, (l.answers as Record<string, string> | null)?.[id], t.lang);
  // "Level 3 · Overflow · brake: sales", for a lead answered with the current quiz.
  const where = (l: { answers: unknown }) => {
    const a = readAnswers(l.answers);
    if (!a) return null;
    const level = levelOf(a);
    return t(
      `Level ${level} · ${LEVELS[level - 1].name.en} · brake: ${ENGINE[brakeOf(a, level)].name.en.toLowerCase()}`,
      `Niveau ${level} · ${LEVELS[level - 1].name.fr} · frein : ${ENGINE[brakeOf(a, level)].name.fr.toLowerCase()}`,
    );
  };
  // "$1,500 to $3,000 a month"; someone with nothing to put in has no "a month".
  const budget = (l: { answers: unknown }) =>
    (l.answers as Record<string, string> | null)?.invest === "none" ? t("No budget for now", "Pas de budget pour l'instant") : answer(l, "invest") && `${answer(l, "invest")} ${t("a month", "par mois")}`;

  return (
    <WindowPage>
      <PageHeader title={t("Sales", "Ventes")} description={t("Your quiz brings businesses in and shows which can afford you.", "Votre questionnaire attire des entreprises et montre lesquelles ont le budget.")} />

      <div className="grid gap-5 @min-[60rem]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t("Your quiz", "Votre questionnaire")} description={t("Put the link in your bio, your ads and your messages.", "Mettez le lien dans votre bio, vos publicités et vos messages.")} />
          <div className="flex flex-col gap-3 p-5">
            <QuizLink url={`${origin}/plan`} />
            <p className="text-[12.5px] leading-relaxed text-muted">
              {entry
                ? t(
                    `Qualified: their budget covers your smallest monthly pack (${entry.name}, ${formatMoney(entry.price_cents, settings?.currency ?? "CAD", t.lang)}), under a quarter of their revenue.`,
                    `Qualifié : son budget couvre votre plus petit forfait mensuel (${entry.name}, ${formatMoney(entry.price_cents, settings?.currency ?? "CAD", t.lang)}), sous le quart de son chiffre d'affaires.`,
                  )
                : t("Add your packs in Onboarding: until then, a lead qualifies from $1,000 a month.", "Ajoutez vos forfaits dans Accueil client : d'ici là, un prospect est qualifié à partir de 1 000 $ par mois.")}{" "}
              {t("Add", "Ajoutez")} <code className="rounded bg-white/[0.08] px-1 py-px text-[11.5px] whitespace-nowrap">?from=instagram</code>{" "}
              {t("to the link to see where each lead came from.", "au lien pour voir d'où vient chaque prospect.")}
            </p>
          </div>
        </Card>
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: t("New", "Nouveaux"), value: all.filter((l) => l.status === "new").length, tone: "text-accent" },
            { label: t("Qualified", "Qualifiés"), value: all.filter((l) => l.tier === "qualified").length, tone: "text-success" },
            { label: t("Waiting for a call", "En attente d'un appel"), value: all.filter((l) => l.wants_call && open(l)).length, tone: "text-ink" },
            { label: t("Became clients", "Devenus clients"), value: all.filter((l) => l.status === "won").length, tone: "text-ink" },
          ].map((s) => (
            <div key={s.label} className="frost flex flex-col justify-between rounded-[20px] p-4">
              <p className="text-[13px] text-muted">{s.label}</p>
              <p className={cx("mt-3 font-display text-[38px] leading-none font-bold tracking-tight tabular-nums", s.tone)}>{s.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-7 mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-[17px] font-semibold text-ink">{t("Leads", "Prospects")}</h2>
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === "all" ? "/sales" : `/sales?show=${f.key}`}
            aria-current={show === f.key ? "page" : undefined}
            className={cx("inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium", show === f.key ? "bg-white/[0.16] text-ink" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.11]")}
          >
            {t(f.label)} <span className="text-muted tabular-nums">{count(f.key)}</span>
          </Link>
        ))}
      </div>

      {!shown.length ? (
        <EmptyState title={all.length ? t("Nothing here", "Rien ici") : t("No leads yet", "Aucun prospect pour l'instant")}>
          {all.length ? t("No lead matches this filter.", "Aucun prospect ne correspond à ce filtre.") : t("Share your quiz link: each business that finishes it shows up here.", "Partagez le lien de votre questionnaire : chaque entreprise qui le termine apparaît ici.")}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.map((l) => (
            <li key={l.id}>
              <Link href={`/sales/${l.id}`} className="frost flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-4 py-3.5">
                <Avatar name={l.business} size={38} />
                <div className="min-w-0 flex-1 basis-[220px]">
                  <p className="truncate text-[14.5px] font-semibold text-ink">
                    {l.business} <span className="font-normal text-muted">· {l.first_name}</span>
                  </p>
                  <p className="truncate text-[12.5px] text-ink-2">{where(l) ?? (fromQuiz(l) ? t("Answered an earlier quiz", "A répondu à un ancien questionnaire") : t(originOf({ source: l.source, fromQuiz: false }, null).name))}</p>
                  <p className="truncate text-[12.5px] text-muted">{[budget(l), answer(l, "revenue"), answer(l, "start")].filter(Boolean).join(" · ")}</p>
                </div>
                {l.wants_call && open(l) && (
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent">
                    <PhoneCall size={13} aria-hidden /> {l.call_time && CALL_TIME[l.call_time] ? t(`Call ${CALL_TIME[l.call_time].en}`, `Appeler ${CALL_TIME[l.call_time].fr}`) : t("Call them", "À appeler")}
                  </span>
                )}
                <div className="flex items-center gap-2">
                  {fromQuiz(l) && (
                    <Badge tone={TIER_TONE[l.tier as Tier] ?? "neutral"}>
                      {TIER_LABEL[l.tier as Tier] ? t(TIER_LABEL[l.tier as Tier]) : l.tier} · {l.score}
                    </Badge>
                  )}
                  <Badge tone={STATUS_TONE[l.status] ?? "neutral"}>{LEAD_STATUS[l.status] ? t(LEAD_STATUS[l.status]) : l.status}</Badge>
                </div>
                <span className="min-w-[92px] text-right text-[12.5px] whitespace-nowrap text-muted">
                  <LocalDate value={l.created_at} preset="short" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8 flex flex-wrap gap-2">
        {[
          { href: "/onboarding", label: t("Onboarding", "Accueil client") },
          { href: "/referrals", label: t("Referrals", "Parrainages") },
          { href: "/onboarding/invoices", label: t("Invoices", "Factures") },
        ].map((link) => (
          <Link key={link.href} href={link.href} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]">
            {link.label} <ArrowRight size={14} aria-hidden />
          </Link>
        ))}
      </div>
    </WindowPage>
  );
}
