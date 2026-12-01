import { BarList, PageName, Panel } from "@/components/analytics/figures";
import { compact, pct } from "@/lib/analytics/format";
import { KIND, type AgeRow, type LabelRow } from "@/lib/analytics/types";
import type { Ctx } from "./view";

const WOMEN = "#3987e5";
const MEN = "#d95926";
const OTHER = "rgba(255,255,255,0.3)";

// Who follows each page: age and gender, cities, countries.
export function Audience({ ctx }: { ctx: Ctx }) {
  const { board } = ctx;
  const social = board.active.filter((a) => KIND[a.kind].social);
  const lists = board.numbers.lists;
  const withData = social.filter((a) => ["ages", "cities", "countries"].some((k) => (lists[a.id]?.[k] ?? []).length));
  if (!withData.length) {
    return (
      <Panel title="Audience">
        <p className="py-8 text-center text-[13px] leading-relaxed text-muted">
          {social.length ? "No audience details yet. Instagram gives them once a page has 100 followers; Facebook no longer shares them." : "Connect Instagram or YouTube to see who follows you."}
        </p>
      </Panel>
    );
  }
  return (
    <div className="flex flex-col gap-7">
      {withData.map((a) => {
        const ages = (lists[a.id]?.ages ?? []) as AgeRow[];
        const cities = (lists[a.id]?.cities ?? []) as LabelRow[];
        const countries = (lists[a.id]?.countries ?? []) as LabelRow[];
        const everyone = ages.reduce((t, r) => t + r.women + r.men + r.other, 0);
        const top = Math.max(1, ...ages.map((r) => r.women + r.men + r.other));
        const women = ages.reduce((t, r) => t + r.women, 0);
        const men = ages.reduce((t, r) => t + r.men, 0);
        const lead = [...ages].sort((x, y) => y.women + y.men + y.other - (x.women + x.men + x.other))[0];
        const share = (rows: LabelRow[]) => {
          const sum = rows.reduce((t, r) => t + r.value, 0) || 1;
          // Instagram gives its top places only, so shares are of the followers it places.
          const base = a.kind === "instagram" && a.followers ? Math.max(a.followers, sum) : sum;
          return rows.slice(0, 8).map((r) => ({ label: r.label, value: r.value, display: pct(r.value / base, 0) }));
        };
        return (
          <section key={a.id} className="flex flex-col gap-4">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
              <PageName kind={a.kind} name={`${KIND[a.kind].name} · ${a.handle ?? a.name}`} />
              {a.followers != null && <span className="text-[13px] font-normal text-muted">{compact(a.followers)} {KIND[a.kind].audience}</span>}
            </h2>
            <div className="grid gap-5 @min-[64rem]:grid-cols-3">
              <Panel title="Age and gender" note={everyone > 0 && lead ? `Most are ${lead.label}. ${pct(women / everyone, 0)} women, ${pct(men / everyone, 0)} men.` : undefined}>
                {everyone > 0 ? (
                  <>
                    <ul className="flex flex-col gap-2.5">
                      {ages.map((r) => {
                        const sum = r.women + r.men + r.other;
                        return (
                          <li key={r.label} className="grid grid-cols-[52px_minmax(0,1fr)_42px] items-center gap-2.5 text-[13px]">
                            <span className="text-ink-2">{r.label}</span>
                            <span className="flex h-[8px] gap-[2px]" role="img" aria-label={`${r.label}: ${pct(sum / everyone, 0)} of the audience, ${pct(r.women / Math.max(1, sum), 0)} women`}>
                              {r.women > 0 && <span className="h-full rounded-full" style={{ width: `${(r.women / top) * 100}%`, background: WOMEN }} />}
                              {r.men > 0 && <span className="h-full rounded-full" style={{ width: `${(r.men / top) * 100}%`, background: MEN }} />}
                              {r.other > 0 && <span className="h-full rounded-full" style={{ width: `${(r.other / top) * 100}%`, background: OTHER }} />}
                            </span>
                            <span className="text-right font-medium text-ink tabular-nums">{pct(sum / everyone, 0)}</span>
                          </li>
                        );
                      })}
                    </ul>
                    <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
                      {[["Women", WOMEN], ["Men", MEN], ["Not said", OTHER]].map(([label, color]) => (
                        <span key={label} className="inline-flex items-center gap-1.5">
                          <span aria-hidden className="h-[8px] w-[8px] rounded-[3px]" style={{ background: color }} />
                          {label}
                        </span>
                      ))}
                    </p>
                  </>
                ) : (
                  <p className="py-6 text-center text-[13px] text-muted">Not shared for this page.</p>
                )}
              </Panel>
              <Panel title="Top cities" note={a.kind === "youtube" ? undefined : "Where your followers live."}>
                <BarList rows={share(cities)} color={KIND[a.kind].color} empty={a.kind === "youtube" ? "YouTube doesn't share cities." : "Not shared for this page."} />
              </Panel>
              <Panel title="Top countries" note={a.kind === "youtube" ? "By views, last 90 days." : undefined}>
                <BarList rows={share(countries)} color={KIND[a.kind].color} empty="Not shared for this page." />
              </Panel>
            </div>
          </section>
        );
      })}
    </div>
  );
}
