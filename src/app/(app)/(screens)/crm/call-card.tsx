"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { CalendarCheck, Check, ChevronLeft, ChevronRight, Clock, Copy, Grid3x3, MessageCircle, MessagesSquare, Mic, MicOff, Phone, PhoneMissed, PhoneOff, Smartphone, ThumbsDown, UserRound, UserX, Voicemail } from "lucide-react";
import { Input, Select, Textarea, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { IconChip, PageGlyph } from "@/components/analytics/figures";
import { CallState, Keypad, clock } from "@/components/phone/controls";
import { clearCall, dial, hangUp, mute, onTheLine, usePhoneCall } from "@/components/phone/store";
import { LENGTHS, OUTCOMES, dialable, outcomeName, type Outcome } from "@/lib/crm/types";
import type { Origin } from "@/lib/crm/origin";
import type { ScriptFacts, Tongue } from "@/lib/crm/script";
import { TONE, type Tone } from "@/lib/analytics/tones";
import { l, type L } from "@/lib/i18n";
import { e164, readable } from "@/lib/phone/number";
import { logCall } from "@/app/actions/crm";
import { Ago } from "./ago";
import { ScriptReader } from "./script-reader";

// `script`: what is known about the contact, and the language they speak; the script is written
// from it. `origin`: the ad, the form and the answers that brought them. `at`: when.
export type CallTarget = { id: string; name: string; business: string | null; phone: string | null; script?: { facts: ScriptFacts; tongue: Tongue } | null; origin?: Origin | null; at?: string | null };

const LATER: { label: L; at: () => Date }[] = [
  { label: l("In 2 hours", "Dans 2 heures"), at: () => new Date(Date.now() + 2 * 3_600_000) },
  { label: l("Tomorrow", "Demain"), at: () => atNine(1) },
  { label: l("In 3 days", "Dans 3 jours"), at: () => atNine(3) },
  { label: l("Next week", "La semaine prochaine"), at: () => atNine(7) },
];
function atNine(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 30, 0, 0);
  return d;
}
// The value a date-and-time field takes, in the person's own time.
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

// How each result is drawn.
const DRAWN: Record<Outcome, { icon: ReactNode; tone: Tone | string }> = {
  no_answer: { icon: <PhoneMissed />, tone: "#77777f" },
  voicemail: { icon: <Voicemail />, tone: "#77777f" },
  call_back: { icon: <Clock />, tone: "orange" },
  talked: { icon: <MessagesSquare />, tone: "blue" },
  booked: { icon: <CalendarCheck />, tone: "green" },
  not_interested: { icon: <ThumbsDown />, tone: "red" },
  not_qualified: { icon: <UserX />, tone: "violet" },
  wrong_number: { icon: <PhoneOff />, tone: "#77777f" },
};

export const shownPhone = (phone: string | null) => (phone ? readable(e164(phone) ?? phone) : null);

// A contact's face: their initials on a bead of glass, and the page they came from. Someone the
// CRM only knows by their number has no initials.
export function Face({ name, size, origin, ring }: { name: string; size: number; origin?: Origin | null; ring?: boolean }) {
  const letters = /^[+(\d]/.test(name)
    ? ""
    : name
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join("");
  return (
    <span className={cx("crm-face", ring && "is-ringing")} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {letters || <UserRound size={size * 0.46} />}
      {origin?.platform && (
        <span className="absolute -right-[6%] -bottom-[4%]">
          <PageGlyph kind={origin.platform} size={Math.max(20, Math.round(size * 0.32))} />
        </span>
      )}
    </span>
  );
}

// A round button of the call screen, with its word under it.
function Round({ icon, label, kind, on, disabled, onClick, href }: { icon: ReactNode; label: string; kind?: "go" | "stop"; on?: boolean; disabled?: boolean; onClick?: () => void; href?: string }) {
  const inside = (
    <>
      <span className={cx("call-round", kind === "go" && "is-go", kind === "stop" && "is-stop", on && "is-on")}>{icon}</span>
      <span className={cx("text-[15px]", kind ? "font-semibold text-ink" : "text-ink-2")}>{label}</span>
    </>
  );
  if (href?.startsWith("tel:"))
    return (
      <a href={href} onClick={onClick} className="call-key">
        {inside}
      </a>
    );
  if (href)
    return (
      <Link href={href} className="call-key">
        {inside}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={on} className="call-key">
      {inside}
    </button>
  );
}

// Back to the top of the card: its own pane on a wide window, the page on a narrow one.
const toTop = (card: HTMLElement | null) => [card?.closest(".call-side"), card?.closest(".win-body")].forEach((box) => box?.scrollTo({ top: 0 }));

const toEnd = (card: HTMLElement | null) => [card?.closest(".call-side"), card?.closest(".call-side") && card.closest(".win-body")].forEach((box) => box?.scrollTo({ top: box.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));

// One call from start to finish, on one card, like an iPhone's: who it is and the big green
// button; then the call, with what to say in large type; then how it went, in one tap. Saving
// writes the call down and moves the contact along. `inApp`: the studio has its phone line, so
// the call is placed right here; without it the phone or the computer dials, and the timer runs
// from the tap. `queue`: the card is one of the call list's, and saving brings the next one.
// `textsHere`: the contact's texts are on the same page.
export function CallCard({ target, inApp, queue, onSaved, onClose, textsHere, note }: { target: CallTarget; inApp: boolean; queue?: { at: number; total: number; step: (by: 1 | -1) => void }; onSaved?: (said: string, missed: boolean) => void; onClose?: () => void; textsHere?: boolean; note?: ReactNode }) {
  const t = useT();
  const number = dialable(target.phone);
  const here = inApp && !!e164(target.phone);
  // This contact's call from the app, going on or just over; or someone else's.
  const call = usePhoneCall();
  const mine = call?.leadId === target.id ? call : null;
  const talking = onTheLine(mine);
  const taken = !mine && onTheLine(call);
  // A call made with their own phone: when it started, and how long it was once over.
  const [own, setOwn] = useState<{ from: number; seconds: number | null } | null>(null);
  const [ticks, setTicks] = useState(0);
  const [writing, setWriting] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState<Outcome | null>(null);
  const [later, setLater] = useState<number | null>(1);
  const [meeting, setMeeting] = useState(() => local(atNine(1)));
  const [minutes, setMinutes] = useState(30);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const timing = own !== null && own.seconds === null;
  useEffect(() => {
    if (!timing) return;
    const id = setInterval(() => setTicks(Math.round((Date.now() - own!.from) / 1000)), 500);
    return () => clearInterval(id);
  }, [timing, own]);

  const over = (mine?.phase === "ended" && !mine.problem) || own?.seconds != null || writing;
  const mode = talking || timing ? "live" : over ? "after" : "ready";
  // Each part starts at its top: a new contact, the call, how it went.
  const card = useRef<HTMLElement>(null);
  useEffect(() => toTop(card.current), [mode]);
  // Nobody picked up: already ticked, unless they say otherwise.
  const outcome = picked ?? (mine?.result === "no_answer" || mine?.result === "busy" ? "no_answer" : null);
  const choice = OUTCOMES.find((o) => o.id === outcome) ?? null;

  const fresh = () => {
    setSaved(null);
    setPicked(null);
    setError(null);
    setWriting(false);
    setOwn(null);
    setKeypad(false);
  };
  const callHere = () => {
    fresh();
    void dial(target);
  };
  const callWithMine = () => {
    fresh();
    setTicks(0);
    setOwn({ from: Date.now(), seconds: null });
  };
  const leave = () => {
    if (mine) clearCall();
    fresh();
  };
  const save = () =>
    start(async () => {
      if (!outcome) return setError(t("Pick how the call went.", "Choisissez comment s'est passé l'appel."));
      const answer = await logCall({
        leadId: target.id,
        outcome,
        seconds: mine ? mine.seconds : (own?.seconds ?? 0),
        phoneCallId: mine?.callId ?? null,
        notes,
        followUpAt: choice?.again && later !== null ? LATER[later].at().toISOString() : null,
        meeting: outcome === "booked" ? { startsAt: new Date(meeting).toISOString(), minutes } : null,
      });
      if (answer.error) return setError(answer.error);
      const said = choice?.again && later !== null ? t(`Saved. Next call: ${LATER[later].label.en.toLowerCase()}.`, `Enregistré. Prochain appel : ${LATER[later].label.fr.toLowerCase()}.`) : t("Call saved.", "Appel enregistré.");
      if (mine) clearCall();
      fresh();
      setNotes("");
      setSaved(said);
      onSaved?.(said, outcome === "no_answer" || outcome === "voicemail");
    });

  const origin = target.origin;
  const last = target.script?.facts.last ?? null;
  const daysAgo = (n: number) => (n <= 0 ? t("today", "aujourd'hui") : n === 1 ? t("yesterday", "hier") : t(`${n} days ago`, `il y a ${n} jours`));
  const phone = shownPhone(target.phone);
  const business = target.business && target.business !== target.name ? target.business : null;
  const texts = textsHere ? "#textos" : `/crm/contacts/${target.id}#textos`;

  return (
    <article ref={card} className="flex flex-col gap-4" aria-label={target.name}>
      <section className="lg call-hero" data-mode={mode} data-call={mine ? "" : undefined} style={{ "--tint": mode === "live" ? "#30d158" : origin?.platform === "instagram" ? TONE.pink : origin?.platform === "facebook" ? TONE.blue : TONE.accent } as React.CSSProperties}>
        {(queue || onClose) && mode === "ready" && (
          <div className="flex items-center justify-between gap-3">
            {onClose ? (
              <button type="button" onClick={onClose} className="crm-back @min-[60rem]:hidden">
                <ChevronLeft size={21} strokeWidth={2.4} aria-hidden /> {t("List", "Liste")}
              </button>
            ) : (
              <span />
            )}
            {queue && (
              <span className="ml-auto flex items-center gap-1">
                <button type="button" onClick={() => queue.step(-1)} disabled={queue.at <= 1} aria-label={t("Previous contact", "Contact précédent")} className="crm-step">
                  <ChevronLeft size={22} aria-hidden />
                </button>
                <span className="min-w-[72px] text-center text-[16px] text-ink-2 tabular-nums">{t(`${queue.at} of ${queue.total}`, `${queue.at} sur ${queue.total}`)}</span>
                <button type="button" onClick={() => queue.step(1)} disabled={queue.at >= queue.total} aria-label={t("Next contact", "Contact suivant")} className="crm-step">
                  <ChevronRight size={22} aria-hidden />
                </button>
              </span>
            )}
          </div>
        )}
        {(note || saved) && (
          <div role="status" className="call-note">
            {saved ? (
              <>
                <Check size={18} strokeWidth={2.6} aria-hidden /> {saved}
              </>
            ) : (
              note
            )}
          </div>
        )}

        <div className="call-who">
          <Face name={target.name} size={mode === "ready" ? 88 : 64} origin={origin} ring={mine?.phase === "ringing" || mine?.phase === "opening"} />
          <div className="min-w-0">
            <h2 className="call-name">{target.name}</h2>
            {mode === "live" || (mode === "after" && !writing) ? (
              <p role="status" className="mt-1 text-[21px] text-ink tabular-nums">
                {mine ? <CallState call={mine} /> : timing ? clock(ticks) : t(`Call ended · ${clock(own?.seconds ?? 0)}`, `Appel terminé · ${clock(own?.seconds ?? 0)}`)}
              </p>
            ) : (
              <>
                {business && <p className="mt-1 text-[18px] text-ink-2">{business}</p>}
                {phone ? (
                  <button
                    type="button"
                    title={t("Copy number", "Copier le numéro")}
                    onClick={async () => {
                      await navigator.clipboard.writeText(number ?? phone).catch(() => {});
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="mt-1 inline-flex items-center gap-2 text-[20px] text-ink-2 tabular-nums hover:text-ink"
                  >
                    {phone} {copied ? <Check size={17} className="text-success" aria-label={t("Copied", "Copié")} /> : <Copy size={16} className="text-muted" aria-hidden />}
                  </button>
                ) : (
                  <p className="mt-1 text-[17px] text-warning">{t("No phone number yet", "Aucun numéro pour l'instant")}</p>
                )}
              </>
            )}
            {mine?.recorded && talking && (
              <p className="mt-1 inline-flex items-center gap-1.5 text-[15px] text-danger">
                <span aria-hidden className="h-2 w-2 rounded-full bg-danger" /> {t("Recorded", "Enregistré")}
              </p>
            )}
          </div>
        </div>

        {mode === "after" && here && !writing && (
          <button type="button" disabled={taken} onClick={callHere} className="crm-chip mx-auto">
            <Phone size={18} aria-hidden /> {t("Call again now", "Rappeler tout de suite")}
          </button>
        )}

        {mode === "ready" && (origin || last) && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {origin && origin.kind !== "manual" && (
              <span className="call-tag">
                {origin.platform && <PageGlyph kind={origin.platform} size={22} />}
                <span className="truncate">{[t(origin.name), origin.detail].filter(Boolean).join(" · ")}</span>
                {target.at && (
                  <span className="shrink-0 text-muted">
                    <Ago value={target.at} />
                  </span>
                )}
              </span>
            )}
            {last && (
              <span className="call-tag">
                <Phone size={16} className="shrink-0 text-muted" aria-hidden /> <span className="truncate">{t(outcomeName(last.outcome))}</span> <span className="shrink-0 text-muted">{daysAgo(last.daysAgo)}</span>
              </span>
            )}
          </div>
        )}
        {mine?.problem && (
          <p role="alert" className="mx-auto max-w-[460px] text-center text-[16px] text-danger">
            <CallState call={mine} />
          </p>
        )}

        <div className="call-keys">
          {mode === "live" ? (
            talking ? (
              <>
                <Round icon={mine!.muted ? <MicOff /> : <Mic />} label={t("Mute", "Muet")} on={mine!.muted} disabled={mine!.phase !== "talking"} onClick={() => mute(!mine!.muted)} />
                <Round icon={<PhoneOff />} label={t("End", "Raccrocher")} kind="stop" onClick={hangUp} />
                <Round icon={<Grid3x3 />} label={t("Keypad", "Clavier")} on={keypad} disabled={mine!.phase !== "talking"} onClick={() => setKeypad(!keypad)} />
              </>
            ) : (
              <Round icon={<PhoneOff />} label={t("I'm done", "J'ai terminé")} kind="stop" onClick={() => setOwn({ from: own!.from, seconds: Math.round((Date.now() - own!.from) / 1000) })} />
            )
          ) : mode === "after" ? null : (
            <>
              <Round icon={<MessageCircle />} label={t("Text", "Texto")} href={texts} />
              {here ? <Round icon={<Phone fill="currentColor" strokeWidth={0} />} label={t("Call", "Appeler")} kind="go" disabled={taken} onClick={callHere} /> : <Round icon={<Phone fill="currentColor" strokeWidth={0} />} label={t("Call", "Appeler")} kind="go" disabled={!number} href={number ? `tel:${number}` : undefined} onClick={callWithMine} />}
              {here ? <Round icon={<Smartphone />} label={t("My phone", "Mon tél.")} href={`tel:${number}`} onClick={callWithMine} /> : textsHere ? <Round icon={<Check />} label={t("Note it", "Noter")} onClick={() => setWriting(true)} /> : <Round icon={<UserRound />} label={t("File", "Fiche")} href={`/crm/contacts/${target.id}`} />}
            </>
          )}
        </div>
        {talking && keypad && (
          <div className="mx-auto w-full max-w-[300px]">
            <Keypad />
          </div>
        )}
        {taken && <p className="text-center text-[15px] text-muted">{t(`You're on a call with ${call!.name}.`, `Vous êtes en ligne avec ${call!.name}.`)}</p>}
        {inApp && number && !here && mode === "ready" && <p className="mx-auto max-w-[460px] text-center text-[15px] text-muted">{t("To call from the app, check this number. Outside Canada and the United States, it starts with + and the country code.", "Pour appeler depuis l'app, vérifiez ce numéro. Hors du Canada et des États-Unis, il commence par + et l'indicatif du pays.")}</p>}
        {mode === "ready" && (
          <div className="flex justify-center gap-6 text-[16px] font-medium text-accent">
            {(here || !textsHere) && (
              <button type="button" onClick={() => setWriting(true)}>
                {t("Note a call", "Noter un appel")}
              </button>
            )}
            {here && !textsHere && <Link href={`/crm/contacts/${target.id}`}>{t("Open their file", "Ouvrir sa fiche")}</Link>}
          </div>
        )}
      </section>

      {mode === "after" ? (
        <section className="lg crm-pane" aria-labelledby={`how-${target.id}`}>
          <h2 id={`how-${target.id}`} className="text-[24px] font-bold tracking-[-0.02em] text-ink">
            {t("How did it go?", "Comment ça s'est passé ?")}
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-2.5 @min-[46rem]:grid-cols-4" role="radiogroup" aria-labelledby={`how-${target.id}`}>
            {OUTCOMES.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={outcome === o.id}
                onClick={() => {
                  setPicked(o.id);
                  setError(null);
                  // What this result asks for (when to call again, the date) comes into view.
                  requestAnimationFrame(() => toEnd(card.current));
                }}
                className="call-how"
              >
                <IconChip icon={DRAWN[o.id].icon} tone={DRAWN[o.id].tone} size={38} />
                <span>{t(o.name)}</span>
              </button>
            ))}
          </div>

          {choice?.again && (
            <>
              <h3 className="crm-h3 mt-6">{t("Call again", "Rappeler")}</h3>
              <div className="mt-2.5 flex flex-wrap gap-2" role="radiogroup" aria-label={t("Call again", "Rappeler")}>
                {LATER.map((option, i) => (
                  <button key={option.label.en} type="button" role="radio" aria-checked={later === i} onClick={() => setLater(i)} className={cx("crm-chip", later === i && "is-on")}>
                    {t(option.label)}
                  </button>
                ))}
                <button type="button" role="radio" aria-checked={later === null} onClick={() => setLater(null)} className={cx("crm-chip", later === null && "is-on")}>
                  {t("No reminder", "Pas de rappel")}
                </button>
              </div>
            </>
          )}
          {outcome === "booked" && (
            <>
              <h3 className="crm-h3 mt-6">{t("When?", "Quand ?")}</h3>
              <div className="mt-2.5 flex flex-wrap gap-2.5">
                <Input type="datetime-local" aria-label={t("Meeting on", "Rendez-vous le")} value={meeting} onChange={(e) => setMeeting(e.target.value)} className="h-12 w-[240px]!" />
                <Select aria-label={t("For", "Durée")} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="h-12 w-[164px]!">
                  {LENGTHS.map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </Select>
              </div>
            </>
          )}
          {choice && (
            <div className="mt-6">
              <Textarea rows={3} value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} placeholder={t("A note: what was said, what comes next.", "Une note : ce qui a été dit, la suite.")} aria-label={t("Notes on the call", "Notes sur l'appel")} />
            </div>
          )}
          <div className="call-finish">
            {error && (
              <p role="alert" className="basis-full text-[16px] text-danger">
                {error}
              </p>
            )}
            <button type="button" disabled={pending || !outcome} onClick={save} className="call-save">
              {pending ? t("Saving…", "Enregistrement…") : queue && queue.total > 1 ? t("Save, next", "Enregistrer, suivant") : t("Save the call", "Enregistrer l'appel")}
            </button>
            <button type="button" onClick={leave} className="px-2 text-[16px] font-medium text-muted hover:text-ink">
              {t("Cancel", "Annuler")}
            </button>
          </div>
        </section>
      ) : (
        <div className="call-help">
          {target.script && <ScriptReader facts={target.script.facts} first={target.script.tongue} />}
          {!!origin?.answers.length && (
            <section className="lg crm-pane call-answers" aria-label={t("What they answered", "Ses réponses")}>
              <h2 className="crm-h2">{t("What they answered", "Ses réponses")}</h2>
              <dl className="mt-3 flex flex-col gap-3.5">
                {origin.answers.map((a, i) => (
                  <div key={i} className="min-w-0">
                    <dt className="text-[15px] leading-snug text-muted">{t(a.label)}</dt>
                    <dd className="mt-0.5 text-[19px] leading-snug font-semibold whitespace-pre-line text-ink">{a.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      )}
    </article>
  );
}
