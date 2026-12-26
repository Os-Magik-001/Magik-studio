"use client";

import { Check, Download, Ear, Scissors, Sparkles } from "lucide-react";
import { useT } from "@/components/i18n";
import { cx } from "@/components/ui";
import type { Step } from "@/lib/clips/data";

const ORDER: Step[] = ["fetch", "listen", "choose", "make"];

// Where the clips are at: the four steps, and how much is done.
export function Making({ step, waiting, progress, made, of }: { step: Step; waiting: boolean; progress: number; made: number; of: number }) {
  const t = useT();
  const at = ORDER.indexOf(step);
  const names = [t("Footage", "Images"), t("Listen", "Écoute"), t("Choose", "Choix"), t("Cut", "Montage")];
  const icons = [Download, Ear, Sparkles, Scissors];
  const title = waiting && step === "fetch" ? t("In line", "En file d'attente") : step === "fetch" ? t("Getting the footage", "Récupération des images") : step === "listen" ? t("Listening to every word", "Écoute de chaque mot") : step === "choose" ? t("Choosing the moments", "Choix des moments") : t(`Clip ${Math.min(of, made + 1)} of ${of}`, `Clip ${Math.min(of, made + 1)} sur ${of}`);
  return (
    <section className="lg rounded-[34px] p-6 @min-[46rem]:p-9">
      <div className="flex items-end justify-between gap-6">
        <h2 className="prod-title is-wide text-ink">{title}</h2>
        <p className="text-[clamp(34px,5cqw,58px)] leading-none font-bold tracking-[-0.045em] text-ink tabular-nums">
          {progress}
          <span className="text-[0.5em] text-muted"> %</span>
        </p>
      </div>
      <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={title} className="clip-tube mt-7">
        <span style={{ width: `${Math.max(3, progress)}%` }} />
      </div>
      <ol className="mt-6 grid grid-cols-4 gap-2">
        {ORDER.map((s, i) => {
          const Icon = i < at ? Check : icons[i];
          return (
            <li key={s} aria-current={i === at ? "step" : undefined} className={cx("flex flex-col items-center gap-2 text-center", i > at && "opacity-45")}>
              <span className={cx("flex h-12 w-12 items-center justify-center rounded-full", i < at ? "bg-accent text-accent-ink" : i === at ? "bg-white/[0.16] text-ink shadow-[inset_0_0_0_1.5px_var(--accent)]" : "bg-white/[0.08] text-ink-2")}>
                <Icon size={21} strokeWidth={i < at ? 2.8 : 2} aria-hidden />
              </span>
              <span className="text-[15px] font-medium text-ink">{names[i]}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-6 text-center text-[16px] text-muted">{t("You can close this. You'll be told when the clips are ready.", "Vous pouvez fermer. On vous prévient quand les clips sont prêts.")}</p>
    </section>
  );
}
