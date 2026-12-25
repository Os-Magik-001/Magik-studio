import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, Plus } from "lucide-react";
import { TinySpark } from "@/components/analytics/figures";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { Figure, FranchiseMark, StatusBadge } from "@/components/franchise/kit";
import { Ago } from "@/components/home/time";
import { buttonClass, cx } from "@/components/ui";
import { TONE } from "@/lib/analytics/tones";
import { loadFranchises, requireOwner, type Franchise } from "@/lib/franchise/data";
import { newsOf } from "@/lib/franchise/news";
import { sayMoney, sayShare } from "@/lib/franchise/share";
import { stepByKey } from "@/lib/franchise/steps";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { FranchiseShell } from "./shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Franchises", "Franchises") };
}

// Every franchise, for the first studio's owner: what the network makes, what waits for them,
// and each franchise with where it stands.
export default async function FranchisesPage() {
  await requireOwner();
  const [t, all] = await Promise.all([getT(), loadFranchises()]);
  const add = (
    <Link href="/franchises/new" aria-label={t("New franchise", "Nouvelle franchise")} title={t("New franchise", "Nouvelle franchise")} className="crm-round">
      <Plus size={24} aria-hidden />
    </Link>
  );
  if (!all.length)
    return (
      <WindowPage>
        <FranchiseShell title={t("Franchises", "Franchises")}>
          <div className="crm-body items-center justify-center py-16 text-center">
            <h2 className="prod-title max-w-[16ch] text-ink">{t("Open your first franchise.", "Ouvrez votre première franchise.")}</h2>
            <p className="mt-4 max-w-[34ch] text-[19px] text-balance text-muted">{t("Its own studio, its own team, and your share every month.", "Son studio, son équipe, et votre part chaque mois.")}</p>
            <Link href="/franchises/new" className={cx(buttonClass("primary"), "prod-cta mt-9")}>
              {t("Start", "Commencer")} <ArrowRight size={19} aria-hidden />
            </Link>
          </div>
        </FranchiseShell>
      </WindowPage>
    );

  // The network's figures are in the currency most of it uses: amounts of two currencies never add up.
  const currency = all.find((f) => f.status === "active")?.currency ?? all[0].currency;
  const same = all.filter((f) => f.currency === currency);
  const sum = (of: (f: Franchise) => number) => sayMoney(same.reduce((n, f) => n + of(f), 0), currency, t.lang);
  const running = all.filter((f) => f.status === "active");
  const news = newsOf(all);
  return (
    <WindowPage>
      <AutoRefresh seconds={60} />
      <FranchiseShell title={t("Franchises", "Franchises")} action={add}>
        <div className="crm-body gap-5">
          <div className="grid grid-cols-2 gap-4 @min-[60rem]:grid-cols-4">
            <Figure label={t("Paid this month", "Encaissé ce mois-ci")} value={sum((f) => f.months.at(-1)!.cents)} note={t("By all their clients", "Par tous leurs clients")} />
            <Figure strong label={t("Your share", "Votre part")} value={sum((f) => f.running)} note={t("Running this month", "En cours ce mois-ci")} />
            <Figure label={t("To receive", "À recevoir")} value={sum((f) => f.statements.filter((s) => s.state !== "paid" && s.currency === currency).reduce((n, s) => n + s.total, 0))} note={t("Statements not paid yet", "Relevés pas encore payés")} />
            <Figure label={t("Active franchises", "Franchises actives")} value={String(running.length)} note={t(`${all.reduce((n, f) => n + f.clients, 0)} clients`, `${all.reduce((n, f) => n + f.clients, 0)} clients`)} />
          </div>
          {news.length > 0 && (
            <ul className="lg crm-group">
              {news.map((n) => (
                <li key={n.key}>
                  <Link href={`/franchises/${n.id}`} className="crm-line">
                    <span aria-hidden className={cx("h-2.5 w-2.5 shrink-0 rounded-full", n.tone === "danger" ? "bg-danger" : n.tone === "accent" ? "bg-accent" : "bg-warning")} />
                    <span className="crm-line-in">
                      <span className="min-w-0 flex-1 text-[17px] text-ink">{t(n.text)}</span>
                      <ChevronRight size={19} className="shrink-0 text-muted/60" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-5 @min-[52rem]:grid-cols-2">
            {all.map((f) => (
              <li key={f.id}>
                <FranchiseCard f={f} t={t} />
              </li>
            ))}
          </ul>
        </div>
      </FranchiseShell>
    </WindowPage>
  );
}

function FranchiseCard({ f, t }: { f: Franchise; t: T }) {
  const money = (c: number) => sayMoney(c, f.currency, t.lang);
  const next = f.steps.next ? stepByKey(f.steps.next) : null;
  const cell = (label: string, value: string, strong?: boolean) => (
    <div className="min-w-0">
      <p className="truncate text-[14px] text-muted">{label}</p>
      <p className={cx("truncate text-[21px] font-semibold tracking-[-0.02em] tabular-nums", strong ? "text-accent" : "text-ink")}>{value}</p>
    </div>
  );
  return (
    <Link href={`/franchises/${f.id}`} className="lg flex h-full flex-col gap-6 rounded-[32px] p-6 transition-transform duration-300 hover:-translate-y-0.5">
      <div className="flex items-center gap-4">
        <FranchiseMark name={f.name} logo={f.logo} size={58} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[24px] leading-tight font-bold tracking-[-0.025em] text-ink">{f.name}</h2>
          <p className="truncate text-[16px] text-muted">{[f.city, f.contact.name].filter(Boolean).join(" · ")}</p>
        </div>
        <StatusBadge f={{ ...f, ready: f.steps.ready }} />
      </div>
      {f.status === "setup" ? (
        <div className="mt-auto">
          <div className="flex gap-1.5" role="img" aria-label={t(`${f.steps.count} steps of ${f.steps.total} done`, `${f.steps.count} étapes sur ${f.steps.total} faites`)}>
            {Array.from({ length: f.steps.total }, (_, i) => (
              <span key={i} className={cx("h-2 flex-1 rounded-full", i < f.steps.count ? "bg-success" : "bg-white/[0.1]")} />
            ))}
          </div>
          <p className="mt-3.5 text-[17px] text-ink">
            {next ? (
              <>
                <span className="text-muted">{next.lane === "house" ? t("Up to you: ", "À vous : ") : t("Up to them: ", "À elle : ")}</span>
                {t(next.label)}
              </>
            ) : (
              t("Ready to launch", "Prête à lancer")
            )}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-4">
            {cell(t("This month", "Ce mois-ci"), money(f.months.at(-1)!.cents))}
            {cell(t(`Your ${sayShare(f.share, "en")}`, `Vos ${sayShare(f.share, "fr")}`), money(f.running), true)}
            {cell(t("Clients", "Clients"), String(f.clients))}
          </div>
          <TinySpark wide values={f.months.map((m) => m.cents)} color={TONE.green} />
          <p className="mt-auto text-[15px] text-muted">
            {f.movedAt || f.seenAt ? (
              <>
                {t("Last activity: ", "Dernière activité : ")}
                <Ago at={[f.movedAt, f.seenAt].filter((x): x is string => !!x).sort().at(-1)!} />
              </>
            ) : (
              t("No activity yet", "Aucune activité")
            )}
          </p>
        </>
      )}
    </Link>
  );
}
