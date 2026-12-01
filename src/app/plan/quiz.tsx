"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { COPY, QUESTIONS, STAGE_NAMES, buildPlan, type Answers, type Locale, type Tier } from "@/lib/lead-quiz";
import { submitLead } from "@/app/actions/leads";

// The quiz, one question at a time: an opening screen, nine taps, who the plan is for, then
// the plan. Nothing is sent before the last step.

type Result = { tier: Tier; pack: string; features: string[] };

export function PlanQuiz({ studio, initialLocale, source }: { studio: string; initialLocale: Locale; source: string }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  // -1: the opening screen. 0..8: the questions. 9: who the plan is for. 10: the plan.
  const [step, setStep] = useState(-1);
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [contact, setContact] = useState({ firstName: "", business: "", wantsCall: true, callTime: "morning" });
  const [result, setResult] = useState<Result | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const t = (text: Record<Locale, string>) => text[locale].replaceAll("{studio}", studio);
  const total = QUESTIONS.length;

  // Each screen starts at its top, and a screen reader hears its title.
  useEffect(() => {
    if (step >= 0) top.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const language = (
    <div role="radiogroup" aria-label="Language" className="inline-flex h-8 rounded-full bg-white/[0.07] p-[3px] text-[12.5px] font-medium">
      {(["en", "fr"] as const).map((l) => (
        <button key={l} type="button" role="radio" aria-checked={locale === l} onClick={() => setLocale(l)} className={cx("rounded-full px-3 uppercase", locale === l ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}>
          {l}
        </button>
      ))}
    </div>
  );

  // ---------------------------------------------------------------- the opening screen
  if (step === -1) {
    return (
      <div className="animate-rise-in flex flex-col">
        <div className="flex items-center justify-between gap-3">
          <p className="kicker">{t(COPY.kicker)}</p>
          {language}
        </div>
        <h1 className="mt-4 max-w-[16ch] font-display text-[34px] leading-[1.05] font-bold tracking-[-0.03em] text-ink sm:text-[46px]">{t(COPY.title)}</h1>
        <p className="mt-4 max-w-[56ch] text-[15.5px] leading-relaxed text-ink-2">{t(COPY.lead)}</p>
        <div className="mt-7">
          <button type="button" onClick={() => setStep(0)} className="glass-tint inline-flex h-[52px] items-center gap-2 rounded-full px-8 text-[16px] font-semibold transition-transform hover:-translate-y-px active:scale-[0.98]">
            {t(COPY.begin)} <ArrowRight size={18} aria-hidden />
          </button>
        </div>
        <ol className="mt-9 grid gap-3 sm:grid-cols-3">
          {COPY.steps.map((s, k) => (
            <li key={k} className="flex items-start gap-3 rounded-[18px] bg-white/[0.045] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent">{k + 1}</span>
              <span>
                <span className="block text-[14.5px] font-semibold text-ink">{t(s.title)}</span>
                <span className="block text-[13px] text-muted">{t(s.text)}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-[12.5px] text-muted">{t(COPY.promise)}</p>
      </div>
    );
  }

  const bar = (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => setStep(step - 1)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-ink-2 hover:bg-white/8 hover:text-ink">
        <ArrowLeft size={15} aria-hidden /> {t(COPY.back)}
      </button>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.09]" role="progressbar" aria-valuemin={0} aria-valuemax={total + 1} aria-valuenow={Math.min(step, total) + 1}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${((Math.min(step, total) + 1) / (total + 1)) * 100}%` }} />
      </div>
      <span className="w-14 text-right text-[12.5px] text-muted tabular-nums">
        {Math.min(step + 1, total)} {t(COPY.of)} {total}
      </span>
    </div>
  );

  // ---------------------------------------------------------------- a question
  if (step < total) {
    const q = QUESTIONS[step];
    const pick = (value: string) => {
      setAnswers((a) => ({ ...a, [q.id]: value }));
      // Long enough to see the choice land.
      window.setTimeout(() => setStep((s) => (s === step ? s + 1 : s)), 170);
    };
    return (
      <div key={q.id} className="animate-rise-in flex flex-col">
        {bar}
        <div ref={top} tabIndex={-1} className="mt-7 outline-none">
          <h2 className="font-display text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink sm:text-[30px]">{t(q.title)}</h2>
          {q.help && <p className="mt-2 text-[14px] text-muted">{t(q.help)}</p>}
        </div>
        <div role="radiogroup" aria-label={t(q.title)} className={cx("mt-6 grid gap-2.5", q.options.length > 6 && "sm:grid-cols-2")}>
          {q.options.map((option) => {
            const chosen = answers[q.id] === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={chosen}
                onClick={() => pick(option.id)}
                className={cx(
                  "flex min-h-[54px] items-center justify-between gap-3 rounded-[16px] px-4 py-3 text-left text-[15.5px] font-medium transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.99]",
                  chosen
                    ? "bg-accent-soft text-ink shadow-[inset_0_0_0_1.5px_rgb(var(--accent-rgb)/0.7)]"
                    : "bg-white/[0.055] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-white/[0.1]",
                )}
              >
                <span>{t(option.label)}</span>
                <span aria-hidden className={cx("flex h-5 w-5 shrink-0 items-center justify-center rounded-full", chosen ? "bg-accent text-accent-ink" : "shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.22)]")}>
                  {chosen && <Check size={13} strokeWidth={3.2} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- who the plan is for
  if (step === total) {
    return (
      <div className="animate-rise-in flex flex-col">
        {bar}
        <div ref={top} tabIndex={-1} className="mt-7 outline-none">
          <h2 className="font-display text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink sm:text-[30px]">{t(COPY.contactTitle)}</h2>
          <p className="mt-2 text-[14px] text-muted">{t(COPY.contactText)}</p>
        </div>
        <ActionForm
          action={submitLead}
          onSuccess={(r) => {
            const tier = r.data?.tier;
            setResult({ tier: tier === "qualified" || tier === "possible" ? tier : "not_yet", pack: r.data?.pack ?? "", features: (r.data?.features ?? "").split("\n").filter(Boolean) });
            setStep(total + 1);
          }}
          className="mt-6 flex flex-col gap-4"
        >
          <input type="hidden" name="answers" value={JSON.stringify(answers)} />
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="source" value={source} />
          <input type="hidden" name="wantsCall" value={contact.wantsCall ? "1" : "0"} />
          <input type="hidden" name="callTime" value={contact.callTime} />
          {/* People never see this field; bots fill it. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t(COPY.firstName)}>
              <Input name="firstName" required maxLength={80} autoComplete="given-name" className="h-12 text-[15.5px]" value={contact.firstName} onChange={(e) => setContact({ ...contact, firstName: e.target.value })} />
            </Field>
            <Field label={t(COPY.business)}>
              <Input name="business" required maxLength={160} autoComplete="organization" className="h-12 text-[15.5px]" value={contact.business} onChange={(e) => setContact({ ...contact, business: e.target.value })} />
            </Field>
            <Field label={t(COPY.email)}>
              <Input name="email" type="email" maxLength={200} autoComplete="email" inputMode="email" className="h-12 text-[15.5px]" />
            </Field>
            <Field label={t(COPY.phone)}>
              <Input name="phone" type="tel" maxLength={40} autoComplete="tel" inputMode="tel" className="h-12 text-[15.5px]" />
            </Field>
            <Field label={t(COPY.instagram)} className="sm:col-span-2">
              <Input name="instagram" maxLength={60} autoComplete="off" autoCapitalize="none" placeholder="@" className="h-12 text-[15.5px]" />
            </Field>
          </div>
          <div className="rounded-[16px] bg-white/[0.045] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
            <label className="flex cursor-pointer items-center gap-3 text-[14.5px] font-medium text-ink">
              <input type="checkbox" checked={contact.wantsCall} onChange={(e) => setContact({ ...contact, wantsCall: e.target.checked })} className="h-[18px] w-[18px] accent-[var(--accent)]" />
              {t(COPY.call)}
            </label>
            {contact.wantsCall && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <span className="text-[13px] text-muted">{t(COPY.callTime)}</span>
                <div role="radiogroup" aria-label={t(COPY.callTime)} className="inline-flex h-9 rounded-full bg-white/[0.07] p-[3px]">
                  {COPY.times.map((time) => (
                    <button
                      key={time.id}
                      type="button"
                      role="radio"
                      aria-checked={contact.callTime === time.id}
                      onClick={() => setContact({ ...contact, callTime: time.id })}
                      className={cx("rounded-full px-3.5 text-[13px] font-medium", contact.callTime === time.id ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}
                    >
                      {t(time.label)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <SubmitButton pendingText={t(COPY.sending)} className="h-[52px] text-[16px]">
            {t(COPY.see)}
          </SubmitButton>
          <p className="text-[12.5px] text-muted">{t(COPY.consent)}</p>
        </ActionForm>
      </div>
    );
  }

  // ---------------------------------------------------------------- the plan
  const plan = buildPlan(answers as Answers, locale);
  const tier = result?.tier ?? "not_yet";
  const closing = COPY.closing[tier];
  return (
    <div className="animate-rise-in flex flex-col gap-5">
      <div ref={top} tabIndex={-1} className="outline-none">
        <p className="kicker">{t(COPY.planFor)}</p>
        <h1 className="mt-1.5 font-display text-[32px] leading-[1.08] font-bold tracking-[-0.03em] text-ink sm:text-[40px]">{contact.business}</h1>
      </div>

      <Block title={t(COPY.whereYouAre)}>
        <ol className="grid grid-cols-4 gap-1.5" aria-label={t(COPY.whereYouAre)}>
          {STAGE_NAMES.map((name, k) => (
            <li key={k} aria-current={k === plan.stage ? "step" : undefined} className="flex flex-col gap-2">
              <span className={cx("h-1.5 rounded-full", k <= plan.stage ? "bg-accent" : "bg-white/[0.1]")} />
              <span className={cx("text-[11.5px] leading-tight sm:text-[12.5px]", k === plan.stage ? "font-semibold text-ink" : "text-muted")}>{t(name)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[15px] leading-relaxed text-ink-2">{plan.stageText}</p>
      </Block>

      <section className="rounded-[20px] bg-accent-soft p-5 shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.3)] sm:p-6">
        <h2 className="kicker">{t(COPY.first)}</h2>
        <p className="mt-2 font-display text-[22px] leading-snug font-bold tracking-[-0.015em] text-ink sm:text-[24px]">{plan.focusTitle}</p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{plan.focusText}</p>
      </section>

      <Block title={t(COPY.next)}>
        <ol className="flex flex-col">
          {plan.months.map((m, k) => (
            <li key={k} className="relative flex gap-4 pb-5 last:pb-0">
              {k < plan.months.length - 1 && <span aria-hidden className="absolute top-8 bottom-0 left-[15px] w-px bg-white/[0.12]" />}
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-[13.5px] font-semibold text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]">{k + 1}</span>
              <div className="min-w-0 pt-0.5">
                <p className="text-[12.5px] text-muted">{m.when}</p>
                <p className="text-[15.5px] font-semibold text-ink">{m.title}</p>
                <p className="mt-1 text-[14.5px] leading-relaxed text-ink-2">{m.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Block>

      <div className="grid gap-5 sm:grid-cols-2">
        <Block title={t(COPY.rhythm)}>
          <p className="text-[15px] leading-relaxed text-ink-2">{plan.rhythm}</p>
        </Block>
        <Block title={t(COPY.ideas)}>
          <ul className="flex flex-col gap-2">
            {plan.ideas.map((idea) => (
              <li key={idea} className="flex gap-2.5 text-[14.5px] leading-snug text-ink-2">
                <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                {idea}
              </li>
            ))}
          </ul>
        </Block>
      </div>

      {result?.pack && tier !== "not_yet" && (
        <Block title={t(COPY.fit)}>
          <p className="font-display text-[20px] font-bold tracking-[-0.01em] text-ink">{result.pack}</p>
          {result.features.length > 0 && (
            <ul className="mt-2.5 flex flex-col gap-1.5">
              {result.features.map((f) => (
                <li key={f} className="flex gap-2.5 text-[14.5px] text-ink-2">
                  <Check size={15} strokeWidth={2.6} aria-hidden className="mt-[3px] shrink-0 text-accent" />
                  {f}
                </li>
              ))}
            </ul>
          )}
        </Block>
      )}

      <section className="rounded-[20px] bg-white/[0.06] p-5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)] sm:p-6">
        <p className="font-display text-[20px] leading-snug font-bold tracking-[-0.01em] text-ink">
          {contact.firstName ? `${contact.firstName}, ` : ""}
          {lower(t(closing.title), !!contact.firstName)}
        </p>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{t(contact.wantsCall ? closing.call : closing.noCall)}</p>
      </section>
    </div>
  );
}

// "You're a good fit" after a name and a comma: "Lina, you're a good fit".
const lower = (sentence: string, after: boolean) => (after ? sentence[0].toLowerCase() + sentence.slice(1) : sentence);

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[20px] bg-white/[0.045] p-5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] sm:p-6">
      <h2 className="kicker mb-3">{title}</h2>
      {children}
    </section>
  );
}
