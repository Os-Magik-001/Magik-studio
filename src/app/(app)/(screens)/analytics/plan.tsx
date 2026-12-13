import { Badge } from "@/components/ui";
import { PageName, Panel } from "@/components/analytics/figures";
import type { Tip, TipGroup } from "@/lib/analytics/advice";
import { clock, weekdayName, zoneName } from "@/lib/analytics/time";
import { KIND, POST_KIND } from "@/lib/analytics/types";
import { l, type L, type T } from "@/lib/i18n";
import { PlanToCalendar } from "./tools";
import type { Ctx } from "./view";

const GROUPS: { key: TipGroup; title: L; tone: "danger" | "accent" | "success" }[] = [
  { key: "fix", title: l("Fix first", "À corriger"), tone: "danger" },
  { key: "try", title: l("Try next", "À essayer"), tone: "accent" },
  { key: "keep", title: l("Keep doing", "À garder"), tone: "success" },
];

// The week of posts and every tip, each with the figure behind it.
export function Plan({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const lang = t.lang;
  const { advice, zone } = ctx.board;
  const { plan, tips } = advice;
  return (
    <div className="flex flex-col gap-5">
      <Panel title={t("This week's posts", "Les publications de la semaine")} note={plan.slots.length ? `${plan.basis}${zoneName(zone, lang)}.` : undefined}>
        {plan.slots.length ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {plan.perWeek.map((w) => (
                <span key={w.page} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-[12.5px] text-ink-2">
                  <PageName kind={w.page} />
                  <span className="font-semibold text-ink tabular-nums">{w.count}</span> {t("a week", "par semaine")}
                </span>
              ))}
            </div>
            {/* In a narrow window (a phone), one card per post; in a wide one, a table. */}
            <ul className="flex flex-col gap-2.5 @min-[50rem]:hidden">
              {plan.slots.map((s) => (
                <li key={`${s.accountId}-${s.weekday}-${s.hour}-${s.format}`} className="rounded-[16px] bg-white/[0.045] p-4">
                  <p className="text-[14px] font-semibold text-ink">
                    {weekdayName(s.weekday, lang)} <span className="font-normal text-muted">· {clock(s.hour, s.minute, lang)}</span>
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-2">
                    <span className="font-medium text-ink">{t(POST_KIND[s.format].one)}</span>
                    <PageName kind={s.page} name={t(KIND[s.page].name)} />
                    {s.also.map((o) => (
                      <PageName key={o.accountId} kind={o.page} name={t(KIND[o.page].name)} />
                    ))}
                  </p>
                  <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink">{s.idea}</p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{s.why}</p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto @min-[50rem]:block">
              <table className="w-full min-w-[720px] text-left text-[13px]">
                <thead className="text-[12px] text-muted">
                  <tr className="border-b border-white/[0.07]">
                    {[t("Day", "Jour"), t("Time", "Heure"), t("Where", "Où"), t("Format", "Format"), t("What to post", "Quoi publier"), t("Why", "Pourquoi")].map((h) => (
                      <th key={h} scope="col" className="px-2.5 py-2.5 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {plan.slots.map((s, i) => {
                    const first = i === 0 || plan.slots[i - 1].weekday !== s.weekday;
                    return (
                      <tr key={`${s.accountId}-${s.weekday}-${s.hour}-${s.format}`} className={i > 0 ? "border-t border-white/[0.06]" : undefined}>
                        <td className="px-2.5 py-3 align-top font-semibold whitespace-nowrap text-ink">{first ? weekdayName(s.weekday, lang) : ""}</td>
                        <td className="px-2.5 py-3 align-top whitespace-nowrap text-ink-2 tabular-nums">{clock(s.hour, s.minute, lang)}</td>
                        <td className="px-2.5 py-3 align-top whitespace-nowrap text-ink-2">
                          <span className="flex flex-col gap-1">
                            <PageName kind={s.page} name={t(KIND[s.page].name)} />
                            {s.also.map((o) => (
                              <PageName key={o.accountId} kind={o.page} name={t(KIND[o.page].name)} />
                            ))}
                          </span>
                        </td>
                        <td className="px-2.5 py-3 align-top whitespace-nowrap text-ink-2">{t(POST_KIND[s.format].one)}</td>
                        <td className="max-w-[340px] px-2.5 py-3 align-top text-ink">
                          {s.idea}
                          {s.also.length > 0 && <span className="mt-1 block text-[12.5px] text-muted">{t("Same video on every page.", "La même vidéo sur chaque page.")}</span>}
                        </td>
                        <td className="max-w-[260px] px-2.5 py-3 align-top text-[12.5px] leading-relaxed text-muted">{s.why}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-5">
              <PlanToCalendar scope={ctx.scope} />
            </div>
          </>
        ) : (
          <p className="py-8 text-center text-[13px] text-muted">{t("Connect Instagram, Facebook or YouTube to get a plan.", "Connectez Instagram, Facebook ou YouTube pour obtenir un plan.")}</p>
        )}
      </Panel>

      <div className="grid gap-5 @min-[72rem]:grid-cols-3">
        {GROUPS.map((g) => {
          const mine = tips.filter((tip) => tip.group === g.key);
          return (
            <Panel key={g.key} title={t(g.title)}>
              {mine.length ? (
                <ul className="flex flex-col gap-3">
                  {mine.map((tip) => (
                    <TipCard key={tip.id} tip={tip} tone={g.tone} t={t} />
                  ))}
                </ul>
              ) : (
                <p className="py-4 text-[13px] text-muted">{g.key === "fix" ? t("Nothing to fix.", "Rien à corriger.") : t("Nothing yet.", "Rien pour l'instant.")}</p>
              )}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

function TipCard({ tip, tone, t }: { tip: Tip; tone: "danger" | "accent" | "success"; t: T }) {
  return (
    <li className="rounded-[16px] bg-white/[0.045] p-4">
      {tip.page && (
        <p className="mb-1.5 text-[12px] text-muted">
          <PageName kind={tip.page} />
        </p>
      )}
      <p className="text-[14px] leading-snug font-semibold text-ink">{tip.title}</p>
      <p className="mt-2 flex items-start gap-2 text-[13px] leading-relaxed text-ink">
        <span className="mt-px shrink-0">
          <Badge tone={tone}>{t("Do", "À faire")}</Badge>
        </span>
        <span>{tip.action}</span>
      </p>
      <details className="mt-2 text-[12.5px] text-muted">
        <summary className="cursor-pointer select-none hover:text-ink-2">{t("Why", "Pourquoi")}</summary>
        <p className="mt-1.5 leading-relaxed">{tip.proof}</p>
      </details>
    </li>
  );
}
