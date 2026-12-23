"use client";

import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clapperboard, FileText, Palette, Video, type LucideIcon } from "lucide-react";
import { PageFace } from "@/components/analytics/page-face";
import { useWindowState } from "@/components/desktop/context";
import { useT } from "@/components/i18n";
import { ctaClass, quietClass } from "@/components/production/frame";
import { cx } from "@/components/ui";
import { STEP_NAME, STEP_STATE, type StepKey, type StepState } from "@/lib/production-steps";

// The production of a client, one step at a time: the beads at the top say where it stands, the
// arrows (and the keyboard's) turn the pages. Every page stays mounted, so what someone is
// filling in is still there when they come back to it.

const ICON: Record<StepKey, LucideIcon> = { brand: Palette, plan: CalendarDays, scripts: FileText, shoot: Video, edit: Clapperboard };

const Turn = createContext<{ next: StepKey | null; go: (to: StepKey) => void }>({ next: null, go: () => {} });

// A page, or a question inside it, always starts at its top: the window scrolls back up when
// `on` changes.
export function useTop(on: unknown) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef(on);
  useLayoutEffect(() => {
    if (was.current === on) return;
    was.current = on;
    ref.current?.closest(".win-body")?.scrollTo({ top: 0 });
  }, [on]);
  return <span ref={ref} hidden />;
}

// To the next page. `quiet`: beside a page's own button.
export function NextStep({ quiet }: { quiet?: boolean }) {
  const t = useT();
  const { next, go } = use(Turn);
  if (!next) return null;
  return (
    <button type="button" onClick={() => go(next)} className={quiet ? quietClass : ctaClass()}>
      {quiet ? t("Next step", "Étape suivante") : t(`Next: ${t(STEP_NAME[next])}`, `Suivant : ${t(STEP_NAME[next])}`)} <ArrowRight size={quiet ? 16 : 19} strokeWidth={2.4} aria-hidden />
    </button>
  );
}

// To the step this one waits for.
export function BackToStep({ to }: { to: StepKey }) {
  const t = useT();
  const { go } = use(Turn);
  return (
    <button type="button" onClick={() => go(to)} className={ctaClass()}>
      {t(`Go to ${t(STEP_NAME[to])}`, `Aller à ${t(STEP_NAME[to])}`)} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
    </button>
  );
}

export function ProductionStage({
  client,
  face,
  steps,
  start,
  colors,
  pages,
}: {
  client: { id: string; name: string };
  face: string | null;
  steps: { key: StepKey; state: StepState }[];
  // The page to open on.
  start: StepKey;
  // The client's own colours, for the light of the room.
  colors: string[];
  pages: Partial<Record<StepKey, ReactNode>>;
}) {
  const t = useT();
  const win = useWindowState();
  const [at, setAt] = useState<{ key: StepKey; dir: "next" | "back" }>({ key: start, dir: "next" });
  const index = Math.max(0, steps.findIndex((s) => s.key === at.key));
  const go = useCallback((to: StepKey) => setAt((now) => ({ key: to, dir: steps.findIndex((s) => s.key === to) < steps.findIndex((s) => s.key === now.key) ? "back" : "next" })), [steps]);
  const before = steps[index - 1]?.key ?? null;
  const after = steps[index + 1]?.key ?? null;
  const turn = useMemo(() => ({ next: after, go }), [after, go]);

  // The arrow keys turn the pages of the window in front, unless something is being filled in.
  const active = !win || (win.focused && win.visible);
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable], [role=dialog]")) return;
      const to = e.key === "ArrowRight" ? after : e.key === "ArrowLeft" ? before : null;
      if (to) go(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, after, before, go]);

  const [c1, c2, c3] = [colors[0], colors[1] ?? colors[0], colors[2] ?? colors[1] ?? colors[0]];
  const top = useTop(at.key);
  const light = { "--c1": c1 ?? "var(--accent)", "--c2": c2 ?? "#e24d8b", "--c3": c3 ?? "#338ced" } as CSSProperties;
  const arrow = "hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-white/10 hover:text-ink disabled:opacity-25 @min-[44rem]:flex";

  return (
    <div className="prod-stage" style={light}>
      <div aria-hidden className="prod-light" />
      {top}
      <header className="flex flex-wrap items-center gap-x-6 gap-y-4 @min-[60rem]:grid @min-[60rem]:grid-cols-[minmax(0,1fr)_minmax(0,600px)_minmax(0,1fr)]">
        <Link href={`/clients/${client.id}`} className="flex min-w-0 items-center gap-3 rounded-full py-1 pr-4 pl-1 hover:bg-white/[0.07]">
          <PageFace src={face} name={client.name} size={42} />
          <h1 className="truncate text-[17px] font-semibold tracking-[-0.015em] text-ink">{client.name}</h1>
        </Link>
        <nav aria-label={t("Steps", "Étapes")} className="flex w-full items-start gap-1.5 @min-[44rem]:gap-3">
          <button type="button" className={cx(arrow, "mt-[3px]")} disabled={!before} onClick={() => before && go(before)} aria-label={t("Previous step", "Étape précédente")}>
            <ChevronLeft size={22} aria-hidden />
          </button>
          <ol className="flex min-w-0 flex-1 items-start">
            {steps.map((s, i) => {
              const Icon = ICON[s.key];
              const on = s.key === at.key;
              return (
                <li key={s.key} className={cx("flex items-start", i > 0 && "min-w-0 flex-1")}>
                  {i > 0 && (
                    <span aria-hidden className="prod-tube mx-1.5 @min-[44rem]:mx-2.5" data-full={steps[i - 1].state === "done" ? "" : undefined}>
                      <i />
                    </span>
                  )}
                  <button type="button" data-on={on ? "" : undefined} aria-current={on ? "step" : undefined} onClick={() => go(s.key)} className="prod-step flex w-[46px] shrink-0 flex-col items-center gap-3 @min-[44rem]:w-[58px]">
                    <span className="prod-bead" data-state={s.state}>
                      {s.state === "done" ? <Check size={20} strokeWidth={3} aria-hidden /> : <Icon size={20} strokeWidth={2} aria-hidden />}
                      {s.state === "busy" && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-accent/35" />}
                    </span>
                    <span className={cx("text-[13px] whitespace-nowrap", on ? "font-semibold text-ink" : "font-medium text-ink-2 @max-[44rem]:hidden")}>{t(STEP_NAME[s.key])}</span>
                    <span className="sr-only">{t(STEP_STATE[s.state])}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <button type="button" className={cx(arrow, "mt-[3px]")} disabled={!after} onClick={() => after && go(after)} aria-label={t("Next step", "Étape suivante")}>
            <ChevronRight size={22} aria-hidden />
          </button>
        </nav>
      </header>
      <Turn value={turn}>
        {steps.map((s) => (
          <section key={s.key} hidden={s.key !== at.key} data-dir={at.dir} aria-label={t(STEP_NAME[s.key])} className="prod-page mx-auto flex w-full max-w-[1360px] flex-1 flex-col pt-7 @min-[60rem]:px-6">
            {pages[s.key]}
          </section>
        ))}
      </Turn>
    </div>
  );
}
