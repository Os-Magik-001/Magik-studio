"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, HelpCircle, Minus, Plus, RotateCcw } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Split, Trouble, Wide, ctaClass, quietClass, type Head, type How } from "@/components/production/frame";
import { MonthGrid } from "@/components/production/scenes";
import { NextStep, useTop } from "@/components/production/stage";
import { Switch } from "@/components/switch";
import { Avatar, Input, cx } from "@/components/ui";
import { createPlannedVideos, planMonth } from "@/app/actions/production";
import type { PlanIdea } from "@/lib/agent-types";
import { localeOf } from "@/lib/i18n";
import { MAX_PLAN } from "@/lib/production-steps";

// The month: how many videos, then which ideas to keep, then who makes them.

type Person = { id: string; name: string };
type Idea = PlanIdea & { index: number };
type Month = { year: number; month: number; label: string };
const vids = (n: number) => [`${n} ${n === 1 ? "video" : "videos"}`, `${n} ${n <= 1 ? "vidéo" : "vidéos"}`] as const;

export function PlanStep({
  head,
  how,
  howLabel,
  clientId,
  month,
  plan,
  total,
  packCount,
  canPlan,
  error,
  hint,
  people,
}: {
  head: Head;
  how: How;
  howLabel: string;
  clientId: string;
  month: Month;
  plan: { runId: string; ideas: Idea[] } | null;
  // Videos the client has already.
  total: number;
  packCount: number | null;
  canPlan: boolean;
  error: string | null;
  // Something worth knowing before planning, such as the research still running.
  hint: string | null;
  // Who can be given the videos; null when this person can't add videos.
  people: { editors: Person[]; videographers: Person[]; editor: string; videographer: string; dueOn: string } | null;
}) {
  const t = useT();
  const made = plan?.ideas.filter((i) => i.video_id).length ?? 0;
  const left = plan ? plan.ideas.length - made : 0;
  const [view, setView] = useState<"ask" | "ideas" | null>(null);
  const shown = view ?? (plan && !made ? "ideas" : head.state === "done" ? "done" : "ask");
  const top = useTop(shown);

  if (shown === "ideas" && plan)
    return (
      <>
        {top}
        <Ideas key={plan.runId} head={head} plan={plan} month={month} people={people} onAgain={canPlan ? () => setView("ask") : null} onBack={made ? () => setView(null) : null} />
      </>
    );

  if (shown === "done") {
    return (
      <>
        {top}
        <Split
          head={head}
          title={t("The month is planned.", "Le mois est planifié.")}
          line={t(`${vids(made || total)[0]} for ${month.label}.`, `${vids(made || total)[1]} pour ${month.label}.`)}
          scene={<MonthGrid year={month.year} month={month.month} locale={localeOf(t.lang)} videos={made || total} />}
          how={how}
          howLabel={howLabel}
        >
          <NextStep />
          <div className="flex flex-wrap gap-1">
            {left > 0 && people && (
              <button type="button" onClick={() => setView("ideas")} className={quietClass}>
                <Plus size={16} aria-hidden /> {t(`${left} more ${left === 1 ? "idea" : "ideas"}`, `${left} ${left <= 1 ? "autre idée" : "autres idées"}`)}
              </button>
            )}
            {canPlan && (
              <button type="button" onClick={() => setView("ask")} className={quietClass}>
                <RotateCcw size={16} aria-hidden /> {t("Plan again", "Planifier de nouveau")}
              </button>
            )}
          </div>
        </Split>
      </>
    );
  }

  return (
    <>
      {top}
      <Ask head={head} how={how} howLabel={howLabel} clientId={clientId} month={month} packCount={packCount} canPlan={canPlan} error={error} hint={hint} onBack={view ? () => setView(null) : null} />
    </>
  );
}

// ------------------------------------------------------------ how many

function Ask({ head, how, howLabel, clientId, month, packCount, canPlan, error, hint, onBack }: { head: Head; how: How; howLabel: string; clientId: string; month: Month; packCount: number | null; canPlan: boolean; error: string | null; hint: string | null; onBack: (() => void) | null }) {
  const t = useT();
  const [count, setCount] = useState(Math.min(MAX_PLAN, packCount ?? 4));
  const set = (n: number) => setCount(Math.max(1, Math.min(MAX_PLAN, n)));
  const round = "lg flex h-16 w-16 items-center justify-center rounded-full text-ink hover:bg-white/[0.12] active:scale-95 disabled:opacity-30";
  return (
    <Split
      head={head}
      title={t("How many videos?", "Combien de vidéos ?")}
      line={hint ?? t(`For ${month.label}.`, `Pour ${month.label}.`)}
      scene={<MonthGrid year={month.year} month={month.month} locale={localeOf(t.lang)} videos={count} />}
      how={how}
      howLabel={howLabel}
    >
      {error && <Trouble>{error}</Trouble>}
      <ActionForm action={planMonth} className="flex flex-col items-start gap-6">
        <input type="hidden" name="clientId" value={clientId} />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <button type="button" className={round} disabled={count <= 1} onClick={() => set(count - 1)} aria-label={t("One less", "Une de moins")}>
            <Minus size={26} strokeWidth={2.4} aria-hidden />
          </button>
          <input
            name="count"
            inputMode="numeric"
            aria-label={t("Videos", "Vidéos")}
            value={count}
            onChange={(e) => set(Number(e.target.value.replace(/\D/g, "").slice(0, 2)) || 1)}
            onFocus={(e) => e.target.select()}
            className="w-[1.35em] bg-transparent text-center text-[92px] leading-none font-bold tracking-[-0.055em] text-ink tabular-nums focus:outline-none"
          />
          <button type="button" className={round} disabled={count >= MAX_PLAN} onClick={() => set(count + 1)} aria-label={t("One more", "Une de plus")}>
            <Plus size={26} strokeWidth={2.4} aria-hidden />
          </button>
          {packCount && (
            <button type="button" onClick={() => set(packCount)} className={cx("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium", count === packCount ? "bg-success-soft text-success" : "bg-white/8 text-ink-2 hover:text-ink")}>
              {count === packCount && <Check size={15} strokeWidth={2.8} aria-hidden />} {t(`Their pack: ${packCount}`, `Son forfait : ${packCount}`)}
            </button>
          )}
        </div>
        {canPlan && (
          <SubmitButton className="prod-cta" pendingText={t("Starting…", "Lancement…")}>
            {t("Plan the month", "Planifier le mois")} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
          </SubmitButton>
        )}
      </ActionForm>
      {onBack && (
        <button type="button" onClick={onBack} className={quietClass}>
          <ArrowLeft size={16} aria-hidden /> {t("Back", "Retour")}
        </button>
      )}
    </Split>
  );
}

// ------------------------------------------------------------ which ideas, then who

function Ideas({ head, plan, month, people, onAgain, onBack }: { head: Head; plan: { runId: string; ideas: Idea[] }; month: Month; people: Parameters<typeof PlanStep>[0]["people"]; onAgain: (() => void) | null; onBack: (() => void) | null }) {
  const t = useT();
  const open = plan.ideas.filter((i) => !i.video_id);
  const [picked, setPicked] = useState(() => new Set(open.map((i) => i.index)));
  const [why, setWhy] = useState<number | null>(null);
  const [who, setWho] = useState(false);
  const top = useTop(who);
  const [editor, setEditor] = useState(people?.editor ?? "");
  const [videographer, setVideographer] = useState(people?.videographer ?? "");
  const [scripts, setScripts] = useState(true);
  const n = picked.size;
  const toggle = (i: number) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(i)) next.add(i);
      return next;
    });

  return (
    <ActionForm action={createPlannedVideos} className="flex flex-1 flex-col">
      {top}
      <input type="hidden" name="runId" value={plan.runId} />
      {[...picked].map((i) => (
        <input key={i} type="hidden" name="idea" value={i} />
      ))}
      {who && people ? (
        <Split
          head={head}
          title={t("Who makes them?", "Qui s'en occupe ?")}
          line={t(`${vids(n)[0]}. You can change it later on each one.`, `${vids(n)[1]}. Vous pourrez changer sur chacune.`)}
          scene={<MonthGrid year={month.year} month={month.month} locale={localeOf(t.lang)} videos={n} />}
        >
          <input type="hidden" name="editorId" value={editor} />
          <input type="hidden" name="videographerId" value={videographer} />
          {scripts && <input type="hidden" name="writeScripts" value="on" />}
          <People label={t("Editor", "Monteur")} list={people.editors} value={editor} onChange={setEditor} />
          {people.videographers.length > 0 && <People label={t("Videographer", "Vidéaste")} list={people.videographers} value={videographer} onChange={setVideographer} />}
          <div className="flex flex-wrap items-end gap-x-7 gap-y-4">
            <label className="flex flex-col gap-2 text-[14px] font-medium text-ink-2">
              {t("Ready by", "Prêtes pour le")}
              <Input name="dueOn" type="date" defaultValue={people.dueOn} className="h-12 w-44 text-[16px]" />
            </label>
            <div className="flex h-12 items-center gap-3 text-[16px] font-medium text-ink">
              <Switch checked={scripts} onChange={setScripts} label={t("Write the scripts now", "Écrire les scripts maintenant")} />
              <span aria-hidden>{t("Write the scripts now", "Écrire les scripts maintenant")}</span>
            </div>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <SubmitButton className="prod-cta" pendingText={t("Creating…", "Création…")}>
              {t(`Create ${vids(n)[0]}`, `Créer ${vids(n)[1]}`)} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
            </SubmitButton>
            <button type="button" onClick={() => setWho(false)} className={quietClass}>
              <ArrowLeft size={16} aria-hidden /> {t("The ideas", "Les idées")}
            </button>
          </div>
        </Split>
      ) : (
        <Wide
          head={head}
          title={t("Keep the best ones.", "Gardez les meilleures.")}
          line={people ? t(`${n} of ${open.length} kept. Press one to drop it.`, `${n} sur ${open.length} gardées. Touchez une idée pour l'enlever.`) : t("The studio manager chooses.", "Le gestionnaire du studio choisit.")}
          actions={
            <>
              {onBack && (
                <button type="button" onClick={onBack} className={quietClass}>
                  <ArrowLeft size={16} aria-hidden /> {t("Back", "Retour")}
                </button>
              )}
              {onAgain && (
                <button type="button" onClick={onAgain} className={quietClass}>
                  <RotateCcw size={16} aria-hidden /> {t("Other ideas", "D'autres idées")}
                </button>
              )}
              {people && (
                <button type="button" disabled={!n} onClick={() => setWho(true)} className={ctaClass()}>
                  {t(`Continue with ${n}`, `Continuer avec ${n}`)} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
                </button>
              )}
            </>
          }
        >
          <ul className="grid gap-3.5 @min-[42rem]:grid-cols-2 @min-[66rem]:grid-cols-3">
            {plan.ideas.map((idea) => {
              const on = picked.has(idea.index);
              const made = !!idea.video_id;
              const text = why === idea.index ? idea.why : idea.hook;
              return (
                <li key={idea.index} className={cx("lg relative flex min-h-[188px] flex-col rounded-[26px] p-5 transition-opacity", !on && !made && "opacity-45")} style={on ? ({ "--tint": "var(--accent)" } as React.CSSProperties) : undefined}>
                  {/* The whole tile is the switch; the small buttons sit above it. */}
                  {!made && people && <button type="button" aria-pressed={on} aria-label={idea.title} onClick={() => toggle(idea.index)} className="absolute inset-0 rounded-[26px]" />}
                  <div className="pointer-events-none flex items-center justify-between gap-3">
                    <span className="truncate text-[13px] font-medium text-ink-2">{idea.pillar}</span>
                    <span className={cx("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", made ? "bg-success text-success-ink" : on ? "bg-accent text-accent-ink" : "bg-white/8 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.3)]")}>{(on || made) && <Check size={16} strokeWidth={3} aria-hidden />}</span>
                  </div>
                  <h3 className="pointer-events-none mt-3 text-[20px] leading-[1.18] font-semibold tracking-[-0.02em] text-ink">{idea.title}</h3>
                  <p className={cx("pointer-events-none mt-2 text-[15px] leading-snug text-ink-2", why === idea.index ? "" : "line-clamp-3")}>{text}</p>
                  <div className="relative mt-auto flex items-center justify-between pt-4 text-[13px] font-medium text-muted">
                    <span className="tabular-nums">{Math.round(idea.length_seconds)} s</span>
                    {made ? (
                      <Link href={`/videos/${idea.video_id}`} className="inline-flex items-center gap-1 text-success hover:underline">
                        {t("Open the video", "Ouvrir la vidéo")} <ArrowRight size={14} aria-hidden />
                      </Link>
                    ) : (
                      <button type="button" aria-expanded={why === idea.index} onClick={() => setWhy(why === idea.index ? null : idea.index)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 hover:bg-white/10 hover:text-ink">
                        <HelpCircle size={15} aria-hidden /> {why === idea.index ? t("The hook", "L'accroche") : t("Why it works", "Pourquoi ça marche")}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Wide>
      )}
    </ActionForm>
  );
}

// People as pills, one picked.
export function People({ label, list, value, onChange, none }: { label: string; list: Person[]; value: string; onChange: (id: string) => void; none?: string }) {
  const t = useT();
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2">
      <span className="text-[14px] font-medium text-ink-2">{label}</span>
      <div className="flex flex-wrap gap-2">
        {[...list, { id: "", name: none ?? t("Nobody yet", "Plus tard") }].map((p) => (
          <button
            key={p.id || "none"}
            type="button"
            role="radio"
            aria-checked={value === p.id}
            onClick={() => onChange(p.id)}
            className={cx("inline-flex h-12 items-center gap-2.5 rounded-full text-[16px] font-medium", p.id ? "pr-5 pl-2" : "px-5", value === p.id ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.14)] hover:bg-white/[0.12] hover:text-ink")}
          >
            {p.id && (
              <span className={cx("rounded-full", value === p.id && "bg-black/70")}>
                <Avatar name={p.name} size={34} />
              </span>
            )}
            {p.name}
          </button>
        ))}
      </div>
    </div>
  );
}
