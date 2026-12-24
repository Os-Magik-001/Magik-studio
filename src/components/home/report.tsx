import Link from "next/link";
import { ArrowRight, CircleDollarSign, Clapperboard, Eye, UserPlus, Users } from "lucide-react";
import type { ReactNode } from "react";
import type { Viewer } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import { loadScopes } from "@/lib/analytics/data";
import { numbers } from "@/lib/analytics/format";
import type { Tone } from "@/lib/analytics/tones";
import { clientFaces } from "@/lib/client-pictures";
import { loadReport, type Report } from "@/lib/report/data";
import { monthTitle } from "@/lib/report/month";
import { capital, goalCards, money, nextMonthWord } from "@/lib/report/words";
import { cx } from "@/components/ui";
import { Delta, IconChip, PageGlyph } from "@/components/analytics/figures";
import { NoStats } from "@/components/analytics/no-stats";
import { PageFace } from "@/components/analytics/page-face";
import { Panel } from "@/components/home/panels";

// The monthly report on the desktop: the month's four numbers, each network's, what to aim for next
// month, and a way into each client's.
export async function ReportPanel({ viewer }: { viewer: Viewer }) {
  const t = await getT();
  const staff = viewer.role === "admin";
  const [scopes, faces] = staff ? await Promise.all([loadScopes(), clientFaces()]) : [null, new Map<string, string>()];
  const clients = scopes?.clients ?? [];
  // The studio's own month, or its first client's when the studio has no page of its own.
  const id = staff ? (scopes!.studio ? null : (clients.find((c) => c.pages)?.id ?? null)) : viewer.clientId;
  const r = await loadReport(viewer, { clientId: id }, undefined, t);
  const at = id ?? "studio";
  const name = id ? clients.find((c) => c.id === id)?.name : null;
  const { compact } = numbers(t.lang);
  const views = r?.headlines.find((h) => h.key === "views");
  const followers = r?.headlines.find((h) => h.key === "followers");
  const tiles: { key: string; icon: ReactNode; tone: Tone; label: string; value: string; change?: number | null; lower?: boolean }[] = !r
    ? []
    : [
        ...(r.leads ? [{ key: "leads", icon: <UserPlus />, tone: "blue" as const, label: t("Leads", "Leads"), value: String(r.leads.total), change: r.leads.change }] : []),
        ...(r.ads?.perLead != null ? [{ key: "cost", icon: <CircleDollarSign />, tone: "yellow" as const, label: t("Per lead", "Par lead"), value: money(r.ads.perLead, r.ads.currency, t.lang), change: r.ads.perLeadChange, lower: true }] : []),
        ...(views ? [{ key: "views", icon: <Eye />, tone: "violet" as const, label: t("Views", "Vues"), value: views.value === null ? "–" : compact(views.value), change: views.change }] : []),
        ...(followers?.gained != null ? [{ key: "followers", icon: <Users />, tone: "aqua" as const, label: t("Followers", "Abonnés"), value: `${followers.gained > 0 ? "+" : ""}${compact(followers.gained)}` }] : []),
        ...(r.videos ? [{ key: "videos", icon: <Clapperboard />, tone: "orange" as const, label: t("Videos", "Vidéos"), value: String(r.videos.videos) }] : []),
      ].slice(0, 4);
  // Each network with its own number: its views, or else the followers it gained.
  const networks = (r?.pages ?? []).flatMap((p) => {
    const seen = p.headlines.find((h) => h.key === "views");
    const came = p.headlines.find((h) => h.key === "followers");
    if (seen?.value != null) return [{ kind: p.kind, name: p.name, views: compact(seen.value), unit: t("views", "vues") }];
    if (came?.gained != null) return [{ kind: p.kind, name: p.name, views: `${came.gained > 0 ? "+" : ""}${compact(came.gained)}`, unit: t("followers", "abonnés") }];
    return [];
  }).slice(0, 4);
  const goals = r ? goalCards(r, t).slice(0, 2) : [];
  const tips = r ? [r.leadTips[0], r.pageTips[0]].filter((x) => !!x) : [];
  const others = clients.filter((c) => c.id !== id);
  const title = (of: Report) => (
    <div>
      <p className="px-1 text-[13px] text-muted">{[name, t("Social media, leads and videos", "Réseaux, leads et vidéos")].filter(Boolean).join(" · ")}</p>
      <p className="px-1 font-display text-[28px] leading-tight font-bold tracking-[-0.03em] text-ink">{monthTitle(of.month.key, t.lang)}</p>
    </div>
  );
  return (
    <Panel
      id="report"
      href={`/report?for=${at}`}
      title={t("Monthly report", "Rapport du mois")}
      className="h-full"
      action={
        <Link href={`/report?for=${at}`} className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
          {t("Open", "Ouvrir")} <ArrowRight size={13} aria-hidden />
        </Link>
      }
    >
      <div className="flex min-h-full flex-col gap-4 px-4 pt-4 pb-4">
        {!r || !tiles.length ? (
          <>
            {r && title(r)}
            <NoStats>{t("The report fills in once the pages are connected.", "Le rapport se remplit une fois les pages connectées.")}</NoStats>
          </>
        ) : (
          <>
            {title(r)}
            <div className="grid grid-cols-2 gap-2">
              {tiles.map((x) => (
                <div key={x.key} className="lg-row min-w-0 rounded-[18px] p-3">
                  <p className="flex items-center gap-2 text-[13px] text-ink-2">
                    <IconChip icon={x.icon} tone={x.tone} size={22} /> <span className="truncate">{x.label}</span>
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-display text-[24px] leading-none font-semibold tracking-[-0.025em] text-ink tabular-nums">{x.value}</span>
                    {x.change != null && <Delta change={x.change} lowerIsBetter={x.lower} />}
                  </p>
                </div>
              ))}
            </div>
            {networks.length > 0 && (
              <ul className="flex flex-col gap-1.5" aria-label={t("Each network", "Chaque réseau")}>
                {networks.map((p) => (
                  <li key={`${p.kind}${p.name}`} className="lg-row flex items-center gap-3 rounded-[16px] px-3 py-2.5">
                    <PageGlyph kind={p.kind} size={28} />
                    <span className="min-w-0 flex-1 truncate text-[14.5px] text-ink">{p.name}</span>
                    <span className="shrink-0 text-right text-[12.5px] leading-tight text-muted tabular-nums">
                      <span className="block text-[16px] font-semibold text-ink">{p.views}</span>
                      {p.unit}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(goals.length > 0 || tips.length > 0) && (
              <div>
                <p className="mb-2 px-1 text-[15px] font-semibold text-ink">{t(`${capital(nextMonthWord(r, "en"))}: do better`, `${capital(nextMonthWord(r, "fr"))} : faire mieux`)}</p>
                <ul className="flex flex-col gap-1.5">
                  {goals.map((g) => (
                    <li key={g.id} className="lg-row flex items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5 text-[14.5px]">
                      <span className="min-w-0">
                        <span className="block truncate text-ink">{g.label}</span>
                        <span className="block truncate text-[12.5px] text-muted">{g.at}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 tabular-nums">
                        <span className="text-muted">{g.from}</span>
                        <ArrowRight size={14} strokeWidth={2.4} aria-hidden className="text-success" />
                        <span className="text-[17px] font-semibold text-ink">{g.to}</span>
                      </span>
                    </li>
                  ))}
                  {goals.length < 2 &&
                    tips.slice(0, 2 - goals.length).map((x) => (
                      <li key={x.id} className="lg-row rounded-[16px] px-3.5 py-2.5 text-[14.5px] leading-snug text-ink">
                        {x.title}
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </>
        )}
        {others.length > 0 && (
          <div className={cx("mt-auto flex items-center gap-2 overflow-x-auto pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden")}>
            {others.slice(0, 12).map((c) => (
              <Link key={c.id} href={`/report?for=${c.id}`} title={c.name} className="lg-row inline-flex h-10 shrink-0 items-center gap-2 rounded-full pr-4 pl-1.5 text-[13.5px] font-medium text-ink-2 hover:bg-white/[0.1] hover:text-ink">
                <PageFace src={faces.get(c.id) ?? null} name={c.name} size={28} />
                <span className="max-w-[130px] truncate">{c.name}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
