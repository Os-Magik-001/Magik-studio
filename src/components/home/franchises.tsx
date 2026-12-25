import Link from "next/link";
import { ArrowRight, Store } from "lucide-react";
import { TinySpark } from "@/components/analytics/figures";
import { FranchiseMark, StatusBadge } from "@/components/franchise/kit";
import { Panel } from "@/components/home/panels";
import { Badge, buttonClass, cx } from "@/components/ui";
import { TONE } from "@/lib/analytics/tones";
import { loadFranchise, loadFranchises, type Franchise } from "@/lib/franchise/data";
import { newsOf } from "@/lib/franchise/news";
import { sayMoney, sayShare } from "@/lib/franchise/share";
import { nextFor, stepByKey, wordsFor } from "@/lib/franchise/steps";
import { getT } from "@/lib/i18n-server";

// The franchises on the desktop: every one of them for the first studio's owner, and its own
// month for a franchise's managers.

const Bar = ({ f }: { f: Franchise }) => (
  <span aria-hidden className="flex gap-1">
    {Array.from({ length: f.steps.total }, (_, i) => (
      <span key={i} className={cx("h-1.5 flex-1 rounded-full", i < f.steps.count ? "bg-success" : "bg-white/[0.12]")} />
    ))}
  </span>
);

export async function FranchisesPanel() {
  const [t, all] = await Promise.all([getT(), loadFranchises()]);
  const live = all.filter((f) => f.status !== "ended");
  if (!live.length) return null;
  const currency = live[0].currency;
  const sum = (of: (f: Franchise) => number) => sayMoney(live.filter((f) => f.currency === currency).reduce((n, f) => n + of(f), 0), currency, t.lang);
  const news = newsOf(live).length;
  return (
    <Panel id="franchises" href="/franchises" title={t("Franchises", "Franchises")} icon={<Store size={16} className="text-accent" aria-hidden />} action={news > 0 && <Badge tone="warning">{t(`${news} to see`, `${news} à voir`)}</Badge>} className="h-full">
      <div className="flex flex-col gap-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="lg-row rounded-[20px] p-4">
            <p className="text-[13.5px] text-muted">{t("Paid this month", "Encaissé ce mois-ci")}</p>
            <p className="mt-1 text-[24px] font-semibold tracking-[-0.025em] text-ink tabular-nums">{sum((f) => f.months.at(-1)!.cents)}</p>
          </div>
          <div className="lg-row rounded-[20px] p-4">
            <p className="text-[13.5px] text-muted">{t("Your share", "Votre part")}</p>
            <p className="mt-1 text-[24px] font-semibold tracking-[-0.025em] text-accent tabular-nums">{sum((f) => f.running)}</p>
          </div>
        </div>
        <ul className="flex flex-col gap-1">
          {live.map((f) => (
            <li key={f.id}>
              <Link href={`/franchises/${f.id}`} className="flex items-center gap-3.5 rounded-[18px] p-2.5 transition-colors hover:bg-white/[0.06]">
                <FranchiseMark name={f.name} logo={f.logo} size={42} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-semibold text-ink">{f.name}</span>
                  {f.status === "setup" ? (
                    <span className="mt-1.5 block">
                      <Bar f={f} />
                    </span>
                  ) : (
                    <span className="block truncate text-[13.5px] text-muted">
                      {f.clients} {f.clients > 1 ? t("clients", "clients") : t("client", "client")}
                    </span>
                  )}
                </span>
                {f.status === "active" && !f.paused ? (
                  <>
                    <TinySpark values={f.months.map((m) => m.cents)} color={TONE.green} />
                    <span className="shrink-0 text-right text-[15.5px] font-semibold text-ink tabular-nums">{sayMoney(f.months.at(-1)!.cents, f.currency, t.lang)}</span>
                  </>
                ) : (
                  <StatusBadge f={{ ...f, ready: f.steps.ready }} />
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

export async function MyFranchisePanel({ agencyId }: { agencyId: string }) {
  const [t, f] = await Promise.all([getT(), loadFranchise(agencyId)]);
  if (!f || f.status === "ended") return null;
  const money = (c: number) => sayMoney(c, f.currency, t.lang);
  const step = nextFor(f.facts, "franchise");
  const open = f.statements.filter((s) => (s.state === "due" || s.state === "late") && s.total > 0).reduce((n, s) => n + s.total, 0);
  return (
    <Panel id="franchise" href="/franchise" title={t("My franchise", "Ma franchise")} icon={<Store size={16} className="text-accent" aria-hidden />} className="h-full">
      {f.status === "setup" ? (
        <div className="flex h-full flex-col justify-center gap-6 p-6">
          <Bar f={f} />
          <div>
            <p className="text-[15px] text-muted">{step ? t("Next step", "Prochaine étape") : t("Everything is done", "Tout est fait")}</p>
            <p className="mt-1 text-[28px] leading-tight font-bold tracking-[-0.03em] text-ink">{step ? t(wordsFor(stepByKey(step), "franchise").label) : t("Magik launches your franchise.", "Magik lance votre franchise.")}</p>
          </div>
          <div>
            <Link href="/franchise" className={cx(buttonClass(step ? "primary" : "secondary"), "h-12 px-6 text-[16px]")}>
              {step ? t("Go on", "Continuer") : t("See", "Voir")} <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-4">
          {(
            [
              [t("Paid this month", "Encaissé ce mois-ci"), money(f.months.at(-1)!.cents), "text-ink"],
              [t(`Magik's share, ${sayShare(f.share, "en")}`, `Part de Magik, ${sayShare(f.share, "fr")}`), money(f.running), "text-ink"],
              [t("To pay now", "À payer maintenant"), money(open), open ? "text-accent" : "text-ink"],
            ] as const
          ).map(([label, value, tone]) => (
            <Link key={label} href="/franchise" className="lg-row flex items-baseline justify-between gap-3 rounded-[20px] p-4 transition-colors hover:bg-white/[0.08]">
              <span className="text-[15px] text-ink-2">{label}</span>
              <span className={cx("text-[22px] font-semibold tracking-[-0.02em] tabular-nums", tone)}>{value}</span>
            </Link>
          ))}
        </div>
      )}
    </Panel>
  );
}
