import { Badge } from "@/components/ui";
import { PageName, Panel } from "@/components/analytics/figures";
import type { Tip, TipGroup } from "@/lib/analytics/advice";
import { WEEKDAYS, clock, zoneName } from "@/lib/analytics/time";
import { KIND, POST_KIND } from "@/lib/analytics/types";
import { PlanToCalendar } from "./tools";
import type { Ctx } from "./view";

const GROUPS: { key: TipGroup; title: string; note: string; tone: "danger" | "accent" | "success" }[] = [
  { key: "fix", title: "Fix first", note: "What is costing you views or followers right now.", tone: "danger" },
  { key: "try", title: "Try next", note: "What your numbers say would bring more.", tone: "accent" },
  { key: "keep", title: "Keep doing", note: "What is working.", tone: "success" },
];

// The week of posts and every tip, each with the figure behind it.
export function Plan({ ctx }: { ctx: Ctx }) {
  const { advice, zone } = ctx.board;
  const { plan, tips } = advice;
  return (
    <div className="flex flex-col gap-5">
      <Panel title="This week's posts" note={plan.slots.length ? `${plan.basis} Times are in ${zoneName(zone)}.` : undefined}>
        {plan.slots.length ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {plan.perWeek.map((w) => (
                <span key={w.page} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 text-[12.5px] text-ink-2">
                  <PageName kind={w.page} />
                  <span className="font-semibold text-ink tabular-nums">{w.count}</span> a week
                </span>
              ))}
            </div>
            {/* In a narrow window (a phone), one card per post; in a wide one, a table. */}
            <ul className="flex flex-col gap-2.5 @min-[50rem]:hidden">
              {plan.slots.map((s) => (
                <li key={`${s.accountId}-${s.weekday}-${s.hour}-${s.format}`} className="rounded-[16px] bg-white/[0.045] p-4">
                  <p className="text-[14px] font-semibold text-ink">
                    {WEEKDAYS[s.weekday]} <span className="font-normal text-muted">· {clock(s.hour, s.minute)}</span>
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-2">
                    <span className="font-medium text-ink">{POST_KIND[s.format].one}</span>
                    <PageName kind={s.page} name={KIND[s.page].name} />
                    {s.also.map((o) => (
                      <PageName key={o.accountId} kind={o.page} name={KIND[o.page].name} />
                    ))}
                  </p>
                  <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink">{s.idea}</p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{s.why}.</p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto @min-[50rem]:block">
              <table className="w-full min-w-[720px] text-left text-[13px]">
                <thead className="text-[12px] text-muted">
                  <tr className="border-b border-white/[0.07]">
                    {["Day", "Time", "Where", "Format", "What to post", "Why then"].map((h) => (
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
                        <td className="px-2.5 py-3 align-top font-semibold whitespace-nowrap text-ink">{first ? WEEKDAYS[s.weekday] : ""}</td>
                        <td className="px-2.5 py-3 align-top whitespace-nowrap text-ink-2 tabular-nums">{clock(s.hour, s.minute)}</td>
                        <td className="px-2.5 py-3 align-top whitespace-nowrap text-ink-2">
                          <span className="flex flex-col gap-1">
                            <PageName kind={s.page} name={KIND[s.page].name} />
                            {s.also.map((o) => (
                              <PageName key={o.accountId} kind={o.page} name={KIND[o.page].name} />
                            ))}
                          </span>
                        </td>
                        <td className="px-2.5 py-3 align-top whitespace-nowrap text-ink-2">{POST_KIND[s.format].one}</td>
                        <td className="max-w-[340px] px-2.5 py-3 align-top text-ink">
                          {s.idea}
                          {s.also.length > 0 && <span className="mt-1 block text-[12.5px] text-muted">The same video on every page: no extra work.</span>}
                        </td>
                        <td className="max-w-[300px] px-2.5 py-3 align-top text-[12.5px] leading-relaxed text-muted">{s.why}.</td>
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
          <p className="py-8 text-center text-[13px] text-muted">The plan is built from a social page&apos;s posts. Connect Instagram, Facebook or YouTube to get one.</p>
        )}
      </Panel>

      <div className="grid gap-5 @min-[72rem]:grid-cols-3">
        {GROUPS.map((g) => {
          const mine = tips.filter((t) => t.group === g.key);
          return (
            <Panel key={g.key} title={g.title} note={g.note}>
              {mine.length ? (
                <ul className="flex flex-col gap-3">
                  {mine.map((tip) => (
                    <TipCard key={tip.id} tip={tip} tone={g.tone} />
                  ))}
                </ul>
              ) : (
                <p className="py-4 text-[13px] text-muted">{g.key === "fix" ? "Nothing to fix right now." : "Nothing here yet: it fills in as your pages gather a few weeks of posts."}</p>
              )}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

function TipCard({ tip, tone }: { tip: Tip; tone: "danger" | "accent" | "success" }) {
  return (
    <li className="rounded-[16px] bg-white/[0.045] p-4">
      {tip.page && (
        <p className="mb-1.5 text-[12px] text-muted">
          <PageName kind={tip.page} />
        </p>
      )}
      <p className="text-[14px] leading-snug font-semibold text-ink">{tip.title}</p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{tip.proof}</p>
      <p className="mt-2.5 flex items-start gap-2 text-[13px] leading-relaxed text-ink">
        <span className="mt-px shrink-0">
          <Badge tone={tone}>Do</Badge>
        </span>
        <span>{tip.action}</span>
      </p>
    </li>
  );
}
