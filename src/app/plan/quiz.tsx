"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, CircleCheck, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { LangProvider, useT } from "@/components/i18n";
import { CHAPTERS, COPY, LEVELS, QUESTIONS, buildMap, levelOf, whatIf, type Answers, type Locale, type Tier } from "@/lib/lead-quiz";
import { submitLead } from "@/app/actions/leads";
import { setLanguage } from "@/app/actions/language";

// The growth map, one screen at a time: an opening, ten taps, the level revealed with "who is
// it for", then the map. Nothing is sent before the person opens their map.

type Result = { tier: Tier; pack: string; features: string[] };

// The quiz keeps its own language (a link can ask for one with ?lang=fr); what's inside it
// (form messages, buttons) follows the same, and a choice is remembered for the next visit.
export function PlanQuiz({ studio, initialLocale, source }: { studio: string; initialLocale: Locale; source: string }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const choose = (code: Locale) => {
    if (code === locale) return;
    setLocale(code);
    setLanguage(code).catch(() => {});
  };
  return (
    <LangProvider lang={locale}>
      <Quiz studio={studio} source={source} locale={locale} setLocale={choose} />
    </LangProvider>
  );
}

function Quiz({ studio, source, locale, setLocale }: { studio: string; source: string; locale: Locale; setLocale: (code: Locale) => void }) {
  // -1: the opening. 0..9: the questions. 10: the level, and who the map is for. 11: the map.
  const [step, setStep] = useState(-1);
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [contact, setContact] = useState({ firstName: "", business: "", wantsCall: true, callTime: "morning" });
  const [result, setResult] = useState<Result | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const t = (text: Record<Locale, string>) => text[locale].replaceAll("{studio}", studio);
  const total = QUESTIONS.length;
  const names = LEVELS.map((level) => level.name[locale]);

  // Each screen starts at its top, and a screen reader hears its title.
  useEffect(() => {
    if (step >= 0) top.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const language = (
    <div role="radiogroup" aria-label={locale === "fr" ? "Langue" : "Language"} className="inline-flex h-8 rounded-full bg-white/[0.07] p-[3px] text-[12.5px] font-medium">
      {(["en", "fr"] as const).map((code) => (
        <button key={code} type="button" role="radio" aria-checked={locale === code} onClick={() => setLocale(code)} className={cx("rounded-full px-3 uppercase", locale === code ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}>
          {code}
        </button>
      ))}
    </div>
  );

  // ---------------------------------------------------------------- the opening
  if (step === -1) {
    return (
      <div className="animate-rise-in grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-12">
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center justify-between gap-3">
            <p className="kicker">{t(COPY.kicker)}</p>
            {language}
          </div>
          <h1 className="mt-5 max-w-[14ch] font-display text-[38px] leading-[1.02] font-bold tracking-[-0.035em] text-ink sm:text-[54px]">{t(COPY.title)}</h1>
          <p className="mt-4 max-w-[46ch] text-[16px] leading-relaxed text-ink-2">{t(COPY.lead)}</p>
          <div className="mt-7">
            <button type="button" onClick={() => setStep(0)} className="glass-tint inline-flex h-[56px] items-center gap-2.5 rounded-full px-10 text-[17px] font-semibold transition-transform hover:-translate-y-px active:scale-[0.98]">
              {t(COPY.begin)} <ArrowRight size={19} aria-hidden />
            </button>
          </div>
          <ul className="mt-7 flex flex-col gap-2">
            {COPY.facts.map((fact) => (
              <li key={fact.en} className="flex items-center gap-2.5 text-[14px] text-ink-2">
                <Check size={15} strokeWidth={2.8} aria-hidden className="shrink-0 text-accent" /> {t(fact)}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[12.5px] text-muted">{t(COPY.promise)}</p>
        </div>
        <div className="min-w-0 rounded-[26px] bg-white/[0.04] p-5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] sm:p-7">
          <p className="kicker mb-4">{t(COPY.levels)}</p>
          <ol className="flex flex-col-reverse gap-1.5">
            {names.map((name, k) => (
              <li key={name} className="flex items-center gap-3" style={{ paddingLeft: `${k * 6.5}%` }}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[13px] font-semibold text-ink shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.45)]">{k + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[14.5px] font-semibold text-ink">{name}</span>
                  <span className="block truncate text-[12.5px] text-muted">{LEVELS[k].line[locale]}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  }

  const narrow = "mx-auto w-full max-w-[660px]";
  const bar = (
    <div className="flex items-center gap-3">
      <button type="button" onClick={() => setStep(step - 1)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-ink-2 hover:bg-white/8 hover:text-ink">
        <ArrowLeft size={15} aria-hidden /> {t(COPY.back)}
      </button>
      {/* One segment per question, in three chapters. */}
      <div className="flex flex-1 gap-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(step, total)}>
        {CHAPTERS.map((_, chapter) => (
          <div key={chapter} className="flex flex-1 gap-[3px]" style={{ flexGrow: QUESTIONS.filter((q) => q.chapter === chapter).length }}>
            {QUESTIONS.map((q, k) => (q.chapter === chapter ? <span key={q.id} className={cx("h-1.5 flex-1 rounded-full transition-colors duration-300", k < step ? "bg-accent" : k === step ? "bg-accent/55" : "bg-white/[0.1]")} /> : null))}
          </div>
        ))}
      </div>
      <span className="w-[62px] text-right text-[12.5px] whitespace-nowrap text-muted tabular-nums">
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
      <div key={q.id} className={cx("animate-rise-in flex flex-col", narrow)}>
        {bar}
        <div ref={top} tabIndex={-1} className="mt-8 outline-none">
          <p className="kicker">{t(CHAPTERS[q.chapter])}</p>
          <h2 className="mt-2 font-display text-[27px] leading-tight font-bold tracking-[-0.022em] text-ink sm:text-[32px]">{t(q.title)}</h2>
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
                  "flex min-h-[58px] items-center justify-between gap-3 rounded-[18px] px-5 py-3 text-left text-[16px] font-medium transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.99]",
                  chosen ? "bg-accent-soft text-ink shadow-[inset_0_0_0_1.5px_rgb(var(--accent-rgb)/0.7)]" : "bg-white/[0.055] text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] hover:bg-white/[0.1]",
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

  const full = answers as Answers;
  const level = levelOf(full);

  // ---------------------------------------------------------------- the level, and who the map is for
  if (step === total) {
    return (
      <div className={cx("animate-rise-in flex flex-col", narrow)}>
        {bar}
        <div ref={top} tabIndex={-1} className="mt-7 rounded-[24px] bg-accent-soft p-6 shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.3)] outline-none">
          <p className="kicker">{t(COPY.levelOf).replace("{n}", String(level))}</p>
          <p className="mt-1.5 font-display text-[34px] leading-[1.05] font-bold tracking-[-0.03em] text-ink sm:text-[40px]">{names[level - 1]}</p>
          <p className="mt-2 text-[15.5px] text-ink-2">{LEVELS[level - 1].line[locale]}</p>
          <Trail level={level} names={names} />
        </div>
        <h2 className="mt-7 font-display text-[22px] font-bold tracking-[-0.015em] text-ink">
          {t(COPY.teaser)} {t(COPY.contactTitle)}
        </h2>
        <ActionForm
          action={submitLead}
          onSuccess={(r) => {
            const tier = r.data?.tier;
            setResult({ tier: tier === "qualified" || tier === "possible" ? tier : "not_yet", pack: r.data?.pack ?? "", features: (r.data?.features ?? "").split("\n").filter(Boolean) });
            setStep(total + 1);
          }}
          className="mt-4 flex flex-col gap-4"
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
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[16px] bg-white/[0.045] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
            <label className="flex cursor-pointer items-center gap-3 text-[14.5px] font-medium text-ink">
              <input type="checkbox" checked={contact.wantsCall} onChange={(e) => setContact({ ...contact, wantsCall: e.target.checked })} className="h-[18px] w-[18px] accent-[var(--accent)]" />
              {t(COPY.call)}
            </label>
            {contact.wantsCall && (
              <div role="radiogroup" aria-label={t(COPY.callTime)} className="inline-flex h-9 rounded-full bg-white/[0.07] p-[3px]">
                {COPY.times.map((time) => (
                  <button key={time.id} type="button" role="radio" aria-checked={contact.callTime === time.id} onClick={() => setContact({ ...contact, callTime: time.id })} className={cx("rounded-full px-3.5 text-[13px] font-medium", contact.callTime === time.id ? "bg-white/[0.16] text-ink" : "text-muted hover:text-ink")}>
                    {t(time.label)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <SubmitButton pendingText={t(COPY.sending)} className="h-[54px] text-[16.5px]">
            {t(COPY.see)}
          </SubmitButton>
          <p className="text-[12.5px] text-muted">{t(COPY.consent)}</p>
        </ActionForm>
      </div>
    );
  }

  // ---------------------------------------------------------------- the map
  const map = buildMap(full, locale);
  const tier = result?.tier ?? "not_yet";
  const closing = COPY.closing[tier];
  return (
    <div className="animate-rise-in flex flex-col gap-5">
      <div ref={top} tabIndex={-1} className="outline-none">
        <p className="kicker">{t(COPY.mapFor)}</p>
        <h1 className="mt-1.5 font-display text-[32px] leading-[1.08] font-bold tracking-[-0.03em] text-ink sm:text-[42px]">{contact.business}</h1>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="rounded-[24px] bg-white/[0.045] p-6 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]">
          <p className="kicker">{t(COPY.levelOf).replace("{n}", String(map.level))}</p>
          <p className="mt-1.5 font-display text-[36px] leading-[1.05] font-bold tracking-[-0.03em] text-ink sm:text-[44px]">{map.name}</p>
          <p className="mt-2 text-[16px] text-ink-2">{map.line}</p>
          <Trail level={map.level} names={names} />
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="kicker">{t(COPY.mission)}</dt>
              <dd className="mt-1 text-[15.5px] leading-snug font-semibold text-ink">{map.mission}</dd>
            </div>
            <div>
              <dt className="kicker">{t(COPY.trap)}</dt>
              <dd className="mt-1 text-[15px] leading-snug text-ink-2">{map.trap}</dd>
            </div>
          </dl>
        </section>

        <section className="flex flex-col rounded-[24px] bg-accent-soft p-6 shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.3)]">
          <h2 className="kicker">{t(map.brake.strong ? COPY.edge : COPY.brake)}</h2>
          <p className="mt-1.5 font-display text-[30px] leading-[1.08] font-bold tracking-[-0.025em] text-ink">{map.brake.name}</p>
          <p className="mt-2 text-[15.5px] leading-snug text-ink-2">{map.brake.text}</p>
          {map.brake.said && (
            <p className="mt-3 text-[13.5px] text-muted">
              {t(COPY.said)}
              {locale === "fr" ? " : « " : ": “"}
              {map.brake.said}
              {locale === "fr" ? " »" : "”"}
            </p>
          )}
          <h3 className="kicker mt-6 mb-3">{t(COPY.engines)}</h3>
          <ul className="flex flex-col gap-2.5">
            {map.scores.map((s) => {
              const isBrake = s.engine === map.brake.engine;
              return (
                <li key={s.engine} className="grid grid-cols-[96px_minmax(0,1fr)_30px] items-center gap-3 text-[13.5px]">
                  <span className={cx(isBrake ? "font-semibold text-ink" : "text-ink-2")}>{s.name}</span>
                  <span className="h-[8px] rounded-full bg-white/[0.09]" role="img" aria-label={`${s.name}: ${s.score} / 100`}>
                    <span className={cx("block h-full rounded-full", isBrake ? "bg-accent" : "bg-white/40")} style={{ width: `${s.score}%` }} />
                  </span>
                  <span className={cx("text-right tabular-nums", isBrake ? "font-semibold text-ink" : "text-muted")}>{s.score}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <Block title={t(COPY.moves)}>
        <p className="mb-4 font-display text-[21px] leading-snug font-bold tracking-[-0.012em] text-ink">{map.move.title}</p>
        <ol className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {map.move.steps.map((s, k) => (
            <li key={k} className="flex gap-3.5 rounded-[18px] bg-white/[0.045] p-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-[14px] font-bold text-accent-ink">{k + 1}</span>
              <div className="min-w-0">
                <p className="text-[12.5px] text-muted">{s.when}</p>
                <p className="mt-0.5 text-[15px] leading-snug text-ink">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        {map.move.tip && <p className="mt-4 text-[14px] leading-relaxed text-ink-2">{map.move.tip}</p>}
      </Block>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Block title={t(COPY.notNow)}>
          <ul className="flex flex-col gap-2.5">
            {map.notNow.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[15px] leading-snug text-ink-2">
                <X size={16} strokeWidth={2.6} aria-hidden className="mt-[3px] shrink-0 text-muted" /> {item}
              </li>
            ))}
          </ul>
        </Block>
        <Block title={t(COPY.ready)}>
          <ul className="flex flex-col gap-2.5">
            {map.ready.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-[15px] leading-snug text-ink-2">
                <CircleCheck size={16} aria-hidden className="mt-[3px] shrink-0 text-accent" /> {item}
              </li>
            ))}
          </ul>
        </Block>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Block title={t(map.brake.strong ? COPY.edge : COPY.whatIf)}>
          <WhatIf answers={full} locale={locale} brake={map.brake.engine} />
        </Block>
        <Block title={t(COPY.videos)}>
          <p className="font-display text-[20px] leading-snug font-bold tracking-[-0.01em] text-ink">{map.videos}</p>
          {result?.pack && tier !== "not_yet" && (
            <div className="mt-4 border-t border-white/[0.08] pt-4">
              <p className="kicker">{t(COPY.fit)}</p>
              <p className="mt-1 text-[16px] font-semibold text-ink">{result.pack}</p>
              {result.features.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {result.features.map((f) => (
                    <li key={f} className="flex gap-2.5 text-[14px] text-ink-2">
                      <Check size={15} strokeWidth={2.6} aria-hidden className="mt-[3px] shrink-0 text-accent" />
                      {f}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Block>
      </div>

      <section className="rounded-[24px] bg-white/[0.06] p-6 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]">
        <p className="font-display text-[21px] leading-snug font-bold tracking-[-0.01em] text-ink">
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

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[24px] bg-white/[0.045] p-6 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]">
      <h2 className="kicker mb-3">{title}</h2>
      {children}
    </section>
  );
}

// The seven levels as a rising trail, with where the business stands on it.
function Trail({ level, names }: { level: number; names: string[] }) {
  const youAreHere = useT()("you are here", "vous êtes ici");
  const x = (k: number) => 4 + k * (92 / 6);
  const y = (k: number) => 80 - k * 10.5;
  const path = (to: number) => Array.from({ length: to }, (_, k) => `${k ? "L" : "M"}${x(k)} ${y(k)}`).join(" ");
  return (
    <div className="relative mt-5 h-[92px]" role="img" aria-label={names.map((n, k) => `${k + 1}. ${n}${k + 1 === level ? ` (${youAreHere})` : ""}`).join(", ")}>
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <path d={path(7)} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path d={path(level)} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {names.map((name, k) => {
        const here = k + 1 === level;
        return (
          <span key={name} aria-hidden className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x(k)}%`, top: `${y(k)}%` }}>
            <span
              className={cx(
                "flex items-center justify-center rounded-full font-bold",
                here ? "h-7 w-7 bg-accent text-[13px] text-accent-ink shadow-[0_0_0_5px_rgb(var(--accent-rgb)/0.22)]" : k + 1 < level ? "h-3.5 w-3.5 bg-accent" : "h-3.5 w-3.5 bg-[#3a3a3e] shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.28)]",
              )}
            >
              {here ? k + 1 : null}
            </span>
          </span>
        );
      })}
    </div>
  );
}

// What lifting the brake a little would bring, with the person's own two numbers.
function WhatIf({ answers, locale, brake }: { answers: Answers; locale: Locale; brake: Parameters<typeof whatIf>[1] }) {
  const [requests, setRequests] = useState("");
  const [purchase, setPurchase] = useState("");
  const line = COPY.whatIfLine[brake][locale];
  if (brake === "organisation") return <p className="font-display text-[20px] leading-snug font-bold tracking-[-0.01em] text-ink">{line}</p>;
  const amount = whatIf(answers, brake, Number(requests), Number(purchase));
  const money = amount === null ? "…" : new Intl.NumberFormat(locale === "fr" ? "fr-CA" : "en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0, currencyDisplay: "narrowSymbol" }).format(Math.round(amount / 10) * 10);
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/\D/g, "").slice(0, 7));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 items-end gap-3">
        <Field label={COPY.requests[locale]}>
          <Input inputMode="numeric" value={requests} onChange={digits(setRequests)} placeholder="40" className="h-12 text-[16px]" />
        </Field>
        <Field label={COPY.purchase[locale]}>
          <Input inputMode="numeric" value={purchase} onChange={digits(setPurchase)} placeholder="250" className="h-12 text-[16px]" />
        </Field>
      </div>
      <p className={cx("font-display text-[19px] leading-snug font-bold tracking-[-0.01em]", amount === null ? "text-muted" : "text-ink")} aria-live="polite">
        {line.replace("{amount}", money)}
      </p>
      <p className="text-[12.5px] text-muted">{COPY.whatIfNote[locale]}</p>
    </div>
  );
}
