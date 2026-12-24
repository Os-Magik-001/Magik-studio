"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, Clapperboard, Eye, FolderOpen, Grid3x3, ListChecks, Mic, MicOff, NotebookPen, Phone, PhoneOff, Receipt, Smartphone, SquarePlay, Star } from "lucide-react";
import { Input, Textarea, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { LocalDate } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { PageFace } from "@/components/analytics/page-face";
import { CallState, Keypad, clock } from "@/components/phone/controls";
import { LATER, Round, atNine, shownPhone, toEnd, toTop, useCardCall } from "@/components/phone/card-parts";
import { hangUp, mute } from "@/components/phone/store";
import { OUTCOME_DRAWN, REASON_DRAWN } from "@/components/service/drawn";
import { TONE, type Tone } from "@/lib/analytics/tones";
import { localeOf, type T } from "@/lib/i18n";
import { e164 } from "@/lib/phone/number";
import type { Fact, ServiceClient } from "@/lib/service/data";
import { OUTCOMES, type Outcome } from "@/lib/service/queue";
import { OUTCOME, REASON, TOPIC } from "@/lib/service/words";
import { logSupportCall, setClientPhone, settleClient } from "@/app/actions/service";
import { Ago } from "../crm/ago";
import { Lines } from "./lines";

// The value a date-and-time field takes, in the person's own time.
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function drawFact(f: Fact, t: T): { icon: ReactNode; tone: Tone; label: string; value: ReactNode; href?: string; alert?: boolean } {
  switch (f.key) {
    case "approval":
      return { icon: <Eye />, tone: "yellow", label: f.script ? t("Script to approve", "Script à approuver") : t("Video to approve", "Vidéo à approuver"), value: f.title, href: f.href };
    case "shoot":
      return { icon: <Clapperboard />, tone: "violet", label: t("Next shoot", "Prochain tournage"), value: <LocalDate value={f.at} preset="when" /> };
    case "videos":
      return { icon: <SquarePlay />, tone: "blue", label: t("Videos", "Vidéos"), value: t(`${f.open} in progress · ${f.delivered} delivered`, `${f.open} en cours · ${f.delivered} ${f.delivered > 1 ? "livrées" : "livrée"}`), href: f.href };
    case "invoice":
      return { icon: <Receipt />, tone: "orange", label: f.late ? t("Overdue invoice", "Facture en retard") : t("Unpaid invoice", "Facture à payer"), value: <><span className="whitespace-nowrap">{new Intl.NumberFormat(localeOf(t.lang), { style: "currency", currency: f.currency }).format(f.cents / 100)}</span> <span className="text-[15px] font-normal whitespace-nowrap text-ink-2">{f.number}</span></>, href: f.href, alert: f.late };
    case "rating":
      return { icon: <Star />, tone: f.overall <= 3 ? "red" : "green", label: t("Last shoot", "Dernier tournage"), value: t(`${f.overall} out of 5`, `${f.overall} sur 5`), alert: f.overall <= 3 };
    case "setup":
      return { icon: <ListChecks />, tone: "aqua", label: t("Setup", "Installation"), value: t("Not finished", "Pas terminée"), href: f.href };
  }
}

// One client's call from start to finish, on one card: who they are and why call them, the call
// with what is going on with them in sight, then how it went, in one tap. `mayEdit`: this person
// can write down their number.
export function ServiceCard({ client: c, inApp, mayEdit, note, onSaved, onClose }: { client: ServiceClient; inApp: boolean; mayEdit: boolean; note: string | null; onSaved: (said: string) => void; onClose: () => void }) {
  const t = useT();
  const number = e164(c.phone);
  const here = inApp && !!number;
  const line = useCardCall({ kind: "client", id: c.id, name: c.name });
  const { mine, talking, taken, timing, own, writing, mode } = line;
  const [keypad, setKeypad] = useState(false);
  const [picked, setPicked] = useState<Outcome | null>(null);
  // One of LATER, "own" for a time picked by hand, or null for no reminder.
  const [later, setLater] = useState<number | "own" | null>(1);
  const [when, setWhen] = useState(() => local(atNine(1)));
  const [notes, setNotes] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const card = useRef<HTMLElement>(null);
  useEffect(() => toTop(card.current), [mode]);
  // Nobody picked up: already ticked, unless they say otherwise.
  const outcome = picked ?? (mine?.result === "no_answer" || mine?.result === "busy" ? "no_answer" : null);
  const again = outcome !== null && outcome !== "solved";

  const fresh = () => {
    setPicked(null);
    setError(null);
    setKeypad(false);
  };
  const save = () =>
    start(async () => {
      if (!outcome) return;
      const at = !again || later === null ? null : later === "own" ? new Date(when) : LATER[later].at();
      if (at && !Number.isFinite(at.getTime())) return setError(t("Pick a date and a time.", "Choisissez une date et une heure."));
      const answer = await logSupportCall({ clientId: c.id, outcome, seconds: line.seconds, notes, again: at?.toISOString() ?? null, phoneCallId: mine?.callId ?? null });
      if (answer.error) return setError(answer.error);
      line.leave();
      fresh();
      setNotes("");
      onSaved(at ? t("saved, you'll call back", "enregistré, à rappeler") : outcome === "solved" ? t("solved", "réglé") : t("saved", "enregistré"));
    });
  const settle = () =>
    start(async () => {
      const answer = await settleClient(c.id);
      if (answer.error) return setError(answer.error);
      onSaved(t("settled", "réglé"));
    });
  const keepNumber = () =>
    start(async () => {
      const answer = await setClientPhone(c.id, typed);
      setError(answer.error ?? null);
    });

  const why = c.why;
  const drawn = why && REASON_DRAWN[why.reason];
  const tint = mode === "live" ? "#30d158" : drawn ? (TONE[drawn.tone as Tone] ?? drawn.tone) : TONE.accent;

  return (
    <article ref={card} className="flex flex-col gap-4" aria-label={c.name}>
      <section className="lg call-hero" data-mode={mode} data-call={mine ? "" : undefined} style={{ "--tint": tint } as React.CSSProperties}>
        {mode === "ready" && (
          <button type="button" onClick={onClose} className="crm-back self-start @min-[60rem]:hidden">
            <ChevronLeft size={21} strokeWidth={2.4} aria-hidden /> {t("List", "Liste")}
          </button>
        )}
        {note && mode === "ready" && (
          <div role="status" className="call-note">
            <Check size={18} strokeWidth={2.6} aria-hidden /> {note}
          </div>
        )}

        <div className="call-who">
          <span className={cx("relative inline-flex shrink-0 rounded-full", (mine?.phase === "ringing" || mine?.phase === "opening") && "crm-face is-ringing")}>
            <PageFace src={c.face} name={c.name} size={mode === "ready" ? 96 : 64} />
          </span>
          <div className="min-w-0">
            <h2 className="call-name">{c.name}</h2>
            {mode === "live" || (mode === "after" && !writing) ? (
              <p role="status" className="mt-1 text-[21px] text-ink tabular-nums">
                {mine ? <CallState call={mine} /> : timing ? clock(line.ticks) : t(`Call ended · ${clock(own?.seconds ?? 0)}`, `Appel terminé · ${clock(own?.seconds ?? 0)}`)}
              </p>
            ) : (
              <p className="mt-1 flex flex-wrap justify-center gap-x-3 text-[19px] text-ink-2 tabular-nums">
                {c.contact && <span>{c.contact}</span>}
                <span className="whitespace-nowrap">{shownPhone(c.phone) ?? t("No number yet", "Aucun numéro pour l'instant")}</span>
              </p>
            )}
            {mine?.recorded && talking && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-[15px] text-danger">
                <span aria-hidden className="h-2 w-2 rounded-full bg-danger" /> {t("Recorded", "Enregistré")}
              </p>
            )}
          </div>
        </div>

        {mode === "after" && here && !writing && (
          <button type="button" disabled={!!taken} onClick={() => (fresh(), line.callHere())} className="crm-chip mx-auto">
            <Phone size={18} aria-hidden /> {t("Call again now", "Rappeler tout de suite")}
          </button>
        )}

        {mode === "ready" && why && (
          <div className="flex justify-center">
            <span className="call-tag">
              <IconChip {...REASON_DRAWN[why.reason]} size={26} />
              <span className="truncate">{[t(REASON[why.reason]), c.topic && c.topic !== "other" ? t(TOPIC[c.topic]) : null].filter(Boolean).join(" · ")}</span>
              {why.section !== "hello" && (
                <span className={cx("shrink-0", c.late ? "text-danger" : "text-muted")}>{why.section === "planned" ? <LocalDate value={why.at} preset="short" /> : <Ago value={why.at} />}</span>
              )}
            </span>
          </div>
        )}
        {mine?.problem && (
          <p role="alert" className="mx-auto max-w-[460px] text-center text-[16px] text-danger">
            <CallState call={mine} />
          </p>
        )}

        {!number && mode === "ready" && mayEdit ? (
          <form
            className="mx-auto flex w-full max-w-[440px] gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              keepNumber();
            }}
          >
            <Input type="tel" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="514 555-0199" aria-label={t("Their phone number", "Son numéro de téléphone")} className="h-[54px] rounded-full! px-5! text-[18px]!" />
            <button type="submit" disabled={pending || !typed.trim()} className="call-save h-[54px]! shrink-0 px-6!">
              {t("Add", "Ajouter")}
            </button>
          </form>
        ) : (
          <div className="call-keys">
            {mode === "live" ? (
              talking ? (
                <>
                  <Round icon={mine!.muted ? <MicOff /> : <Mic />} label={t("Mute", "Muet")} on={mine!.muted} disabled={mine!.phase !== "talking"} onClick={() => mute(!mine!.muted)} />
                  <Round icon={<PhoneOff />} label={t("End", "Raccrocher")} kind="stop" onClick={hangUp} />
                  <Round icon={<Grid3x3 />} label={t("Keypad", "Clavier")} on={keypad} disabled={mine!.phase !== "talking"} onClick={() => setKeypad(!keypad)} />
                </>
              ) : (
                <Round icon={<PhoneOff />} label={t("I'm done", "J'ai terminé")} kind="stop" onClick={line.endMine} />
              )
            ) : mode === "after" ? null : (
              <>
                {c.href ? <Round icon={<FolderOpen />} label={t("File", "Fiche")} href={c.href} /> : here && <Round icon={<NotebookPen />} label={t("Note it", "Noter")} onClick={line.write} />}
                {here ? (
                  <Round icon={<Phone fill="currentColor" strokeWidth={0} />} label={t("Call", "Appeler")} kind="go" disabled={!!taken} onClick={() => (fresh(), line.callHere())} />
                ) : (
                  <Round icon={<Phone fill="currentColor" strokeWidth={0} />} label={t("Call", "Appeler")} kind="go" disabled={!number} href={number ? `tel:${number}` : undefined} onClick={() => (fresh(), line.callWithMine())} />
                )}
                {here ? <Round icon={<Smartphone />} label={t("My phone", "Mon tél.")} href={`tel:${number}`} onClick={() => (fresh(), line.callWithMine())} /> : <Round icon={<NotebookPen />} label={t("Note it", "Noter")} onClick={line.write} />}
              </>
            )}
          </div>
        )}
        {talking && keypad && (
          <div className="mx-auto w-full max-w-[300px]">
            <Keypad />
          </div>
        )}
        {taken && <p className="text-center text-[15px] text-muted">{t(`You're on a call with ${taken}.`, `Vous êtes en ligne avec ${taken}.`)}</p>}
        {!taken && c.busyWith && mode === "ready" && <p className="text-center text-[16px] font-medium text-warning">{t(`${c.busyWith} is on the phone with them.`, `${c.busyWith} est en ligne avec ce client.`)}</p>}
        {error && mode === "ready" && (
          <p role="alert" className="text-center text-[16px] text-danger">
            {error}
          </p>
        )}
        {mode === "ready" && ((here && c.href) || why) && (
          <div className="flex justify-center gap-7 text-[16px] font-medium text-accent">
            {here && c.href && (
              <button type="button" onClick={line.write}>
                {t("Note a call", "Noter un appel")}
              </button>
            )}
            {why && (
              <button type="button" disabled={pending} onClick={settle}>
                {why.section === "hello" ? t("Not needed", "Pas nécessaire") : t("Already settled", "Déjà réglé")}
              </button>
            )}
          </div>
        )}
      </section>

      {mode === "after" ? (
        <section className="lg crm-pane" aria-labelledby={`how-${c.id}`}>
          <h2 id={`how-${c.id}`} className="text-[24px] font-bold tracking-[-0.02em] text-ink">
            {t("How did it go?", "Comment ça s'est passé ?")}
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-2.5 @min-[46rem]:grid-cols-4" role="radiogroup" aria-labelledby={`how-${c.id}`}>
            {OUTCOMES.map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={outcome === o}
                onClick={() => {
                  setPicked(o);
                  setError(null);
                  requestAnimationFrame(() => toEnd(card.current));
                }}
                className="call-how"
              >
                <IconChip {...OUTCOME_DRAWN[o]} size={38} />
                <span>{t(OUTCOME[o])}</span>
              </button>
            ))}
          </div>
          {again && (
            <>
              <h3 className="crm-h3 mt-6">{t("Call back", "Rappeler")}</h3>
              <div className="mt-2.5 flex flex-wrap gap-2" role="radiogroup" aria-label={t("Call back", "Rappeler")}>
                {LATER.map((option, i) => (
                  <button key={option.label.en} type="button" role="radio" aria-checked={later === i} onClick={() => setLater(i)} className={cx("crm-chip", later === i && "is-on")}>
                    {t(option.label)}
                  </button>
                ))}
                <button type="button" role="radio" aria-checked={later === "own"} onClick={() => setLater("own")} className={cx("crm-chip", later === "own" && "is-on")}>
                  {t("Another time", "Autre moment")}
                </button>
                <button type="button" role="radio" aria-checked={later === null} onClick={() => setLater(null)} className={cx("crm-chip", later === null && "is-on")}>
                  {t("No reminder", "Pas de rappel")}
                </button>
              </div>
              {later === "own" && <Input type="datetime-local" aria-label={t("Call back on", "Rappeler le")} value={when} onChange={(e) => setWhen(e.target.value)} className="mt-3 h-12 w-[240px]!" />}
              {later !== null && <p className="mt-3 text-[15px] text-muted">{t("The client sees when you'll call.", "Le client voit quand vous appellerez.")}</p>}
            </>
          )}
          {outcome && (
            <div className="mt-6">
              <Textarea rows={3} value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} placeholder={outcome === "follow_up" ? t("What is left to do?", "Que reste-t-il à faire ?") : t("A note, for the team only.", "Une note, pour l'équipe seulement.")} aria-label={t("Notes on the call", "Notes sur l'appel")} />
            </div>
          )}
          <div className="call-finish">
            {error && (
              <p role="alert" className="basis-full text-[16px] text-danger">
                {error}
              </p>
            )}
            <button type="button" disabled={pending || !outcome} onClick={save} className="call-save">
              {pending ? t("Saving…", "Enregistrement…") : t("Save the call", "Enregistrer l'appel")}
            </button>
            <button type="button" onClick={() => (fresh(), line.leave())} className="px-2 text-[16px] font-medium text-muted hover:text-ink">
              {t("Cancel", "Annuler")}
            </button>
          </div>
        </section>
      ) : (
        <div className="call-help">
          <section className="lg crm-pane" aria-label={t("What to say", "Quoi dire")}>
            {c.note && (
              <>
                <h2 className="crm-h3 text-ink-2!">{t("What they wrote", "Son message")}</h2>
                <blockquote className="mt-2 mb-5 border-l-[3px] border-[var(--accent)] pl-4 text-[19px] leading-snug whitespace-pre-line text-ink">{c.note}</blockquote>
              </>
            )}
            <h2 className="crm-h3 text-ink-2!">{t("To start", "Pour commencer")}</h2>
            <p className="crm-say mt-2">{c.opening}</p>
          </section>
          {c.facts.length > 0 && (
            <section className="lg min-w-0 rounded-[30px] pt-5 pb-2 call-answers" aria-label={t("What's going on", "Où on en est")}>
              <h2 className="crm-h2 px-5.5">{t("What's going on", "Où on en est")}</h2>
              <ul className="mt-2">
                {c.facts.map((f, i) => {
                  const d = drawFact(f, t);
                  const inside = (
                    <>
                      <IconChip icon={d.icon} tone={d.tone} size={36} />
                      <span className="crm-line-in py-3!">
                        <span className="min-w-0 flex-1">
                          <span className={cx("block text-[15px]", d.alert ? "text-danger" : "text-muted")}>{d.label}</span>
                          <span className="block text-[17px] leading-snug font-semibold text-ink">{d.value}</span>
                        </span>
                        {d.href && <ChevronRight size={18} className="shrink-0 text-muted/60" aria-hidden />}
                      </span>
                    </>
                  );
                  return (
                    <li key={i}>
                      {d.href?.startsWith("/invoices") ? (
                        <a href={d.href} target="_blank" rel="noreferrer" className="crm-line">
                          {inside}
                        </a>
                      ) : d.href ? (
                        <Link href={d.href} className="crm-line">
                          {inside}
                        </Link>
                      ) : (
                        <div className="crm-line">{inside}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
      {mode === "ready" && c.lines.length > 0 && (
        <section className="lg rounded-[30px] pt-5 pb-2" aria-label={t("Last calls", "Derniers appels")}>
          <h2 className="crm-h2 px-5.5">{t("Last calls", "Derniers appels")}</h2>
          <div className="mt-1">
            <Lines lines={c.lines} />
          </div>
        </section>
      )}
    </article>
  );
}
