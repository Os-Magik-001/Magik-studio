"use client";

import { useState, type ReactNode } from "react";
import { Banknote, Check, FileSignature, FolderOpen, Globe, Link2, Package, PenLine, Rocket, Store, UserRound, UsersRound } from "lucide-react";
import { useT } from "@/components/i18n";
import { cx } from "@/components/ui";
import { STEPS, wordsFor, type Lane, type StepKey } from "@/lib/franchise/steps";
import { l } from "@/lib/i18n";

// The onboarding of a franchise, one big step at a time: the steps on the left as glass beads,
// the one being done on the right. The first studio sees every step, the franchise its own.

const ICON: Record<StepKey, ReactNode> = {
  file: <FolderOpen size={20} aria-hidden />,
  contract: <FileSignature size={20} aria-hidden />,
  address: <Globe size={20} aria-hidden />,
  link: <Link2 size={20} aria-hidden />,
  account: <UserRound size={20} aria-hidden />,
  sign: <PenLine size={20} aria-hidden />,
  business: <Store size={20} aria-hidden />,
  packs: <Package size={20} aria-hidden />,
  payments: <Banknote size={20} aria-hidden />,
  team: <UsersRound size={20} aria-hidden />,
};
const LANES: Record<Lane, { en: string; fr: string }> = { house: l("Your side", "De votre côté"), franchise: l("The franchise's side", "Du côté de la franchise") };

export function StepStage({ lane, done, next, bodies, last }: { lane?: Lane; done: Record<StepKey, boolean>; next: StepKey | null; bodies: Record<string, ReactNode>; last: { label: string; hint: string; body: ReactNode } }) {
  const t = useT();
  const [picked, setPicked] = useState<{ key: StepKey | "last"; at: StepKey | null } | null>(null);
  // A step that gets done leads to the next one on its own.
  const shown = picked && picked.at === next ? picked.key : (next ?? "last");
  const steps = STEPS.filter((s) => !lane || s.lane === lane);
  const pick = (key: StepKey | "last") => setPicked({ key, at: next });
  const current = steps.find((s) => s.key === shown);
  const row = (key: StepKey | "last", label: string, icon: ReactNode, state: "done" | "current" | "todo") => (
    <li key={key}>
      <button type="button" onClick={() => pick(key)} aria-current={shown === key ? "step" : undefined} className={cx("prod-step flex w-full items-center gap-3.5 rounded-[20px] p-2 pr-3 text-left transition-colors", shown === key ? "bg-white/[0.1]" : "hover:bg-white/[0.05]")}>
        <span className="prod-bead h-[40px]! w-[40px]! shrink-0" data-state={state}>
          {state === "done" ? <Check size={20} strokeWidth={2.6} aria-hidden /> : icon}
        </span>
        <span className={cx("min-w-0 flex-1 truncate text-[17px]", shown === key ? "font-semibold text-ink" : state === "done" ? "text-muted" : "text-ink-2")}>{label}</span>
      </button>
    </li>
  );
  const list = (of: Lane) => steps.filter((s) => s.lane === of).map((s) => row(s.key, t(wordsFor(s, lane).label), ICON[s.key], done[s.key] ? "done" : s.key === next ? "current" : "todo"));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 @min-[60rem]:grid-cols-[330px_minmax(0,1fr)]">
      <section key={shown} className="lg order-1 flex flex-col rounded-[34px] p-7 @min-[60rem]:order-2 @min-[60rem]:min-h-[420px] @min-[60rem]:p-10">
        <h2 className="prod-title is-wide text-ink">{current ? t(wordsFor(current, lane).label) : last.label}</h2>
        <p className="mt-2 text-[18px] text-muted">{current ? t(wordsFor(current, lane).hint) : last.hint}</p>
        <div className="mt-8 flex flex-1 flex-col">{current ? bodies[current.key] : last.body}</div>
      </section>
      <nav aria-label={t("Steps", "Étapes")} className="lg order-2 rounded-[30px] p-3.5 @min-[60rem]:order-1">
        {(lane ? [lane] : (["house", "franchise"] as const)).map((of) => (
          <div key={of} className="mb-2">
            {!lane && <p className="px-3 pt-2 pb-1.5 text-[14px] font-semibold text-muted">{t(LANES[of])}</p>}
            <ol className="flex flex-col gap-0.5">{list(of)}</ol>
          </div>
        ))}
        <ol className="border-t border-white/[0.08] pt-2">{row("last", last.label, <Rocket size={20} aria-hidden />, next ? "todo" : "current")}</ol>
      </nav>
    </div>
  );
}

// A step that is somebody else's turn, or already done: one line, and what it says.
export function StepNote({ done, children }: { done?: boolean; children: ReactNode }) {
  return (
    <p className={cx("flex items-start gap-3 text-[19px] leading-snug", done ? "text-ink" : "text-ink-2")}>
      {done && <Check size={24} strokeWidth={2.6} className="mt-0.5 shrink-0 text-success" aria-hidden />}
      <span className="min-w-0">{children}</span>
    </p>
  );
}
