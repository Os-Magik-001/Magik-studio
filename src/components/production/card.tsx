import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CSSProperties } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { ctaClass } from "@/components/production/frame";
import { cx } from "@/components/ui";
import { getT } from "@/lib/i18n-server";
import { STEP_NAME, STEP_TODO } from "@/lib/production-steps";
import type { Production } from "@/lib/production-view";

// A client's production on their own page: the step to do now, and one button to it. The whole
// process is on its own page, one step at a time (./pages.tsx).
export async function ProductionCard({ p }: { p: Production }) {
  const t = await getT();
  const i = p.steps.findIndex((s) => s.key === p.next);
  const step = p.steps[i];
  const busy = step.state === "busy";
  const [c1, c2, c3] = [p.colors[0], p.colors[1] ?? p.colors[0], p.colors[2] ?? p.colors[0]];
  return (
    <section id="production" aria-labelledby="production-title" className="lg relative scroll-mt-20 overflow-hidden rounded-[30px]" style={{ "--c1": c1 ?? "var(--accent)", "--c2": c2 ?? "#e24d8b", "--c3": c3 ?? "#338ced" } as CSSProperties}>
      {p.live && <AutoRefresh seconds={8} />}
      <div aria-hidden className="prod-light opacity-80" />
      <div className="flex items-center gap-8 p-6 @min-[44rem]:p-9">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-6">
          <div>
            <p className="text-[15px] font-medium text-ink-2">
              {t("Production", "Production")} · {p.finished ? p.month.label : t(`Step ${i + 1} of ${p.steps.length}`, `Étape ${i + 1} sur ${p.steps.length}`)}
            </p>
            <h2 id="production-title" className="mt-2 text-[clamp(28px,4.4cqw,42px)] leading-[1.05] font-bold tracking-[-0.034em] text-balance text-ink">
              {p.finished ? t("Everything is delivered.", "Tout est livré.") : t(STEP_TODO[step.key])}
            </h2>
          </div>
          <ol aria-label={t("Steps", "Étapes")} className="flex w-full max-w-[420px] gap-1.5 @min-[30rem]:gap-2">
            {p.steps.map((s) => (
              <li key={s.key} className="min-w-0 flex-1">
                <span aria-hidden className={cx("block h-[6px] rounded-full", s.state === "done" ? "bg-success" : s.key === step.key ? "bg-accent" : "bg-white/12", s.state === "busy" && "animate-pulse")} />
                <span className={cx("mt-2 block truncate text-[12px] font-medium tracking-[-0.01em] @min-[30rem]:text-[13px]", s.key === step.key ? "text-ink" : "text-muted")}>{t(STEP_NAME[s.key])}</span>
              </li>
            ))}
          </ol>
          <Link href={`/clients/${p.client.id}/production`} className={ctaClass()}>
            {p.finished ? t("See it", "Voir") : busy ? t("Watch it happen", "Suivre") : t("Continue", "Continuer")} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
          </Link>
        </div>
        <div aria-hidden className={cx("prod-orb hidden w-[190px] shrink-0 @min-[44rem]:block", busy && "is-busy", !p.colors.length && "is-clear")}>
          <i />
          <i />
          <i />
        </div>
      </div>
    </section>
  );
}
