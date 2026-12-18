import { Building2, Earth, UsersRound } from "lucide-react";
import { BarList, PageName, Panel } from "@/components/analytics/figures";
import { numbers } from "@/lib/analytics/format";
import { KIND, type AgeRow, type LabelRow } from "@/lib/analytics/types";
import type { Ctx } from "./view";

const WOMEN = "#3987e5";
const MEN = "#d95926";
const OTHER = "rgba(255,255,255,0.3)";

// Light on the top of a bar, as on glass.
const SHEEN = "linear-gradient(180deg, rgba(255,255,255,0.32), rgba(255,255,255,0) 65%)";

// Who follows each page: age and gender, cities, countries.
export function Audience({ ctx }: { ctx: Ctx }) {
  const { board, t } = ctx;
  const { compact, pct } = numbers(t.lang);
  const social = board.active.filter((a) => KIND[a.kind].social);
  const lists = board.numbers.lists;
  const withData = social.filter((a) => ["ages", "cities", "countries"].some((k) => (lists[a.id]?.[k] ?? []).length));
  if (!withData.length) {
    return (
      <Panel icon={<UsersRound />} tone="violet" title={t("Audience", "Audience")}>
        <p className="py-8 text-center text-[13px] leading-relaxed text-muted">
          {social.length ? t("Nothing yet. Instagram shares this from 100 followers.", "Rien pour l'instant. Instagram le montre à partir de 100 abonnés.") : t("Connect Instagram or YouTube to see this.", "Connectez Instagram ou YouTube pour voir ceci.")}
        </p>
      </Panel>
    );
  }
  const notShared = t("Not shared for this page.", "Non fourni pour cette page.");
  return (
    <div className="flex flex-col gap-7">
      {withData.map((a) => {
        const ages = (lists[a.id]?.ages ?? []) as AgeRow[];
        const cities = (lists[a.id]?.cities ?? []) as LabelRow[];
        const countries = (lists[a.id]?.countries ?? []) as LabelRow[];
        const everyone = ages.reduce((s, r) => s + r.women + r.men + r.other, 0);
        const top = Math.max(1, ...ages.map((r) => r.women + r.men + r.other));
        const women = ages.reduce((s, r) => s + r.women, 0);
        const men = ages.reduce((s, r) => s + r.men, 0);
        const lead = [...ages].sort((x, y) => y.women + y.men + y.other - (x.women + x.men + x.other))[0];
        const share = (rows: LabelRow[]) => {
          const sum = rows.reduce((s, r) => s + r.value, 0) || 1;
          // Instagram gives its top places only, so shares are of the followers it places.
          const base = a.kind === "instagram" && a.followers ? Math.max(a.followers, sum) : sum;
          return rows.slice(0, 8).map((r) => ({ label: r.label, value: r.value, display: pct(r.value / base, 0) }));
        };
        return (
          <section key={a.id} className="flex flex-col gap-4">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-ink">
              <PageName kind={a.kind} name={`${t(KIND[a.kind].name)} · ${a.handle ?? a.name}`} />
              {a.followers != null && <span className="text-[13px] font-normal text-muted">{compact(a.followers)} {t(KIND[a.kind].audience)}</span>}
            </h2>
            <div className="grid gap-5 @min-[64rem]:grid-cols-3">
              <Panel icon={<UsersRound />} tone="violet" title={t("Age and gender", "Âge et genre")} note={everyone > 0 && lead ? t(`Most are ${lead.label}. ${pct(women / everyone, 0)} women, ${pct(men / everyone, 0)} men.`, `La plupart ont ${lead.label} ans. ${pct(women / everyone, 0)} de femmes, ${pct(men / everyone, 0)} d'hommes.`) : undefined}>
                {everyone > 0 ? (
                  <>
                    <ul className="flex flex-col gap-2.5">
                      {ages.map((r) => {
                        const sum = r.women + r.men + r.other;
                        return (
                          <li key={r.label} className="grid grid-cols-[52px_minmax(0,1fr)_42px] items-center gap-2.5 text-[13px]">
                            <span className="text-ink-2">{r.label}</span>
                            <span className="flex h-[10px] gap-[2px]" role="img" aria-label={t(`${r.label}: ${pct(sum / everyone, 0)} of the audience, ${pct(r.women / Math.max(1, sum), 0)} women`, `${r.label} : ${pct(sum / everyone, 0)} de l'audience, ${pct(r.women / Math.max(1, sum), 0)} de femmes`)}>
                              {r.women > 0 && <span className="h-full rounded-full" style={{ width: `${(r.women / top) * 100}%`, backgroundColor: WOMEN, backgroundImage: SHEEN }} />}
                              {r.men > 0 && <span className="h-full rounded-full" style={{ width: `${(r.men / top) * 100}%`, backgroundColor: MEN, backgroundImage: SHEEN }} />}
                              {r.other > 0 && <span className="h-full rounded-full" style={{ width: `${(r.other / top) * 100}%`, backgroundColor: OTHER, backgroundImage: SHEEN }} />}
                            </span>
                            <span className="text-right font-medium text-ink tabular-nums">{pct(sum / everyone, 0)}</span>
                          </li>
                        );
                      })}
                    </ul>
                    <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
                      {[[t("Women", "Femmes"), WOMEN], [t("Men", "Hommes"), MEN], [t("Not said", "Non précisé"), OTHER]].map(([label, color]) => (
                        <span key={label} className="inline-flex items-center gap-1.5">
                          <span aria-hidden className="h-[10px] w-[10px] rounded-[3px]" style={{ background: color, boxShadow: `0 0 8px -1px ${color}` }} />
                          {label}
                        </span>
                      ))}
                    </p>
                  </>
                ) : (
                  <p className="py-6 text-center text-[13px] text-muted">{notShared}</p>
                )}
              </Panel>
              <Panel icon={<Building2 />} tone="blue" title={t("Top cities", "Villes principales")}>
                <BarList rows={share(cities)} color={KIND[a.kind].color} empty={a.kind === "youtube" ? t("YouTube doesn't share cities.", "YouTube ne fournit pas les villes.") : notShared} />
              </Panel>
              <Panel icon={<Earth />} tone="aqua" title={t("Top countries", "Pays principaux")}>
                <BarList rows={share(countries)} color={KIND[a.kind].color} empty={notShared} />
              </Panel>
            </div>
          </section>
        );
      })}
    </div>
  );
}
