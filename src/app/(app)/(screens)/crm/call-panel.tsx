"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, ChevronRight, Copy, MessageSquareText, Phone } from "lucide-react";
import { Button, Input, Select, Textarea, cx } from "@/components/ui";
import { useHydrated } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { callScript, type ScriptFacts, type Tongue } from "@/lib/crm/script";
import { LENGTHS, OUTCOMES, dialable, type Outcome } from "@/lib/crm/types";
import { l, type L } from "@/lib/i18n";
import { logCall } from "@/app/actions/crm";
import { e164 } from "@/lib/phone/number";
import { CallControls, CallState, clock } from "@/components/phone/controls";
import { clearCall, dial, onTheLine, usePhoneCall } from "@/components/phone/store";

// `script`: what is known about the contact, and the language they speak; the panel writes the
// script from it.
export type CallTarget = { id: string; name: string; business: string | null; phone: string | null; script?: { facts: ScriptFacts; tongue: Tongue } | null };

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

// Saving folds the panel to one line: the page may be scrolled past it.
const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

// What to say, in a few lines written for this contact. It can be folded away, and read in
// English or in French.
function ScriptCard({ facts, first, voicemail }: { facts: ScriptFacts; first: Tongue; voicemail: boolean }) {
  const t = useT();
  const [tongue, setTongue] = useState<Tongue>(first);
  const [open, setOpen] = useState(true);
  // Times in it are the caller's own: written once the page runs in their browser.
  const ready = useHydrated();
  if (!ready) return null;
  const script = callScript(facts, tongue);
  return (
    <section className="rounded-[14px] bg-white/[0.04] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" aria-label={t("Call script", "Script d'appel")}>
      <div className="flex items-center gap-2 px-3.5 py-2.5">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex flex-1 items-center gap-1.5 text-left text-[13px] font-semibold text-ink">
          {open ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />} {t("Your script", "Votre script")}
        </button>
        <div className="inline-flex rounded-full bg-white/[0.07] p-[2px]" role="radiogroup" aria-label={t("Language of the script", "Langue du script")}>
          {(["en", "fr"] as const).map((code) => (
            <button key={code} type="button" role="radio" aria-checked={tongue === code} onClick={() => setTongue(code)} className={cx("h-6 rounded-full px-2.5 text-[11.5px] font-semibold uppercase", tongue === code ? "bg-white/[0.18] text-ink" : "text-muted hover:text-ink")}>
              {code}
            </button>
          ))}
        </div>
      </div>
      {open && (
        <ol className="flex flex-col gap-2.5 border-t border-white/[0.06] px-3.5 py-3">
          {script.steps.map((step, i) => (
            <li key={step.label} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2">
              <span className="pt-px text-[12px] font-semibold text-accent tabular-nums">{i + 1}</span>
              <span>
                <span className="block text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{step.label}</span>
                <span className="block text-[14px] leading-snug text-ink">{step.say}</span>
              </span>
            </li>
          ))}
          {voicemail && (
            <li className="grid grid-cols-[18px_minmax(0,1fr)] gap-2 rounded-[10px] bg-accent-soft p-2">
              <span aria-hidden />
              <span>
                <span className="block text-[11px] font-semibold tracking-[0.08em] text-accent uppercase">{tongue === "fr" ? "Message vocal" : "Voicemail"}</span>
                <span className="block text-[14px] leading-snug text-ink">{script.voicemail}</span>
              </span>
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

const ROUND = "inline-flex h-12 items-center gap-2.5 rounded-full bg-success px-4 text-[15px] font-semibold whitespace-nowrap text-success-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-110 active:scale-[0.98] disabled:opacity-40 sm:px-6 sm:text-[15.5px]";
const QUIET = "inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 text-[13px] font-medium text-ink-2 hover:bg-white/[0.12]";

// One call, from start to finish: press Call, talk, then say how it went, when to call again,
// and what was said. Saving writes the call down and moves the contact along. `inApp`: the
// studio has its phone line, so the call is placed right here; without it (or with "Use my
// phone") the phone or the computer dials the number, and the timer runs from the tap.
// `texts`: the contact's texts are on the same page (#textos): after a call nobody took, the panel
// offers to write them.
export function CallPanel({ target, inApp, onSaved, texts = false }: { target: CallTarget; inApp: boolean; onSaved?: () => void; texts?: boolean }) {
  const t = useT();
  const number = dialable(target.phone);
  const here = inApp && !!e164(target.phone);
  // This contact's call from the app, going on or just over; or someone else's.
  const call = usePhoneCall();
  const mine = call?.leadId === target.id ? call : null;
  const talking = onTheLine(mine);
  const taken = !mine && onTheLine(call);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [picked, setPicked] = useState<Outcome | null>(null);
  const [later, setLater] = useState<number | null>(1);
  const [meeting, setMeeting] = useState(() => local(atNine(1)));
  const [minutes, setMinutes] = useState(30);
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const stopped = useRef(false);

  // The timer runs from the tap on the number until the outcome is picked.
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => !stopped.current && setSeconds(Math.round((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  // Nobody picked up: already ticked, unless they say otherwise.
  const outcome = picked ?? (mine?.result === "no_answer" || mine?.result === "busy" ? "no_answer" : null);
  const choice = OUTCOMES.find((o) => o.id === outcome) ?? null;
  const pick = (id: Outcome) => {
    stopped.current = true;
    setPicked(id);
    setError(null);
  };
  const save = () =>
    start(async () => {
      if (!outcome) return setError(t("Pick how the call went.", "Choisissez comment s'est passé l'appel."));
      const answer = await logCall({
        leadId: target.id,
        outcome,
        seconds: mine ? mine.seconds : seconds,
        phoneCallId: mine?.callId ?? null,
        notes,
        followUpAt: choice?.again && later !== null ? LATER[later].at().toISOString() : null,
        meeting: outcome === "booked" ? { startsAt: new Date(meeting).toISOString(), minutes } : null,
      });
      if (answer.error) return setError(answer.error);
      setSaved(true);
      if (mine) clearCall();
      onSaved?.();
    });

  if (saved) {
    const missed = outcome === "no_answer" || outcome === "voicemail";
    return (
      <div ref={intoView} className="flex flex-wrap items-center gap-3">
        <p role="status" className="flex items-center gap-2 rounded-[14px] bg-success-soft px-4 py-3 text-[13.5px] font-medium text-success">
          <Check size={15} aria-hidden /> {choice?.again && later !== null ? t(`Call saved. Next call: ${LATER[later].label.en.toLowerCase()}.`, `Appel enregistré. Prochain appel : ${LATER[later].label.fr.toLowerCase()}.`) : t("Call saved.", "Appel enregistré.")}
        </p>
        {texts && missed && (
          <button
            type="button"
            onClick={() => {
              const card = document.getElementById("textos");
              card?.scrollIntoView({ behavior: "smooth", block: "start" });
              card?.querySelector("textarea")?.focus({ preventScroll: true });
            }}
            className={QUIET}
          >
            <MessageSquareText size={14} aria-hidden /> {t("Send them a text", "Lui envoyer un texto")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-[18px] bg-white/[0.045] p-4">
      <div className="flex flex-wrap items-center gap-3">
        {!number && <p className="text-[13.5px] text-warning">{t("No phone number yet. Add one to call.", "Aucun numéro pour l'instant. Ajoutez-en un pour appeler.")}</p>}
        {number && here && !talking && (
          <button
            type="button"
            disabled={taken}
            onClick={() => {
              setStartedAt(null);
              setSeconds(0);
              setPicked(null);
              void dial(target);
            }}
            className={ROUND}
          >
            <Phone size={18} aria-hidden /> {mine ? t("Call again", "Rappeler") : `${t("Call", "Appeler le")} ${target.phone}`}
          </button>
        )}
        {mine && (
          <span role="status" className={cx("text-[15px] tabular-nums", mine.problem ? "text-danger" : "text-ink")}>
            <CallState call={mine} />
          </span>
        )}
        {mine && talking && <CallControls call={mine} />}
        {number && !talking && (
          <>
            <a
              href={`tel:${number}`}
              onClick={() => {
                stopped.current = false;
                setStartedAt(Date.now());
              }}
              className={here ? QUIET : ROUND}
            >
              <Phone size={here ? 14 : 18} aria-hidden /> {here ? t("Use my phone", "Avec mon téléphone") : `${t("Call", "Appeler le")} ${target.phone}`}
            </a>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(number).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className={QUIET}
            >
              {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy number", "Copier le numéro")}
            </button>
          </>
        )}
        {startedAt !== null && !mine && (
          <span className="font-mono text-[15px] text-ink tabular-nums" aria-label={t("Call time", "Durée de l'appel")}>
            {clock(seconds)}
          </span>
        )}
        {taken && <p className="basis-full text-[12.5px] text-muted">{t(`You're on a call with ${call!.name}.`, `Vous êtes en ligne avec ${call!.name}.`)}</p>}
        {inApp && number && !here && <p className="basis-full text-[12.5px] text-muted">{t("To call from the app, check this number. Outside Canada and the United States, it starts with + and the country code.", "Pour appeler depuis l'app, vérifiez ce numéro. Hors du Canada et des États-Unis, il commence par + et l'indicatif du pays.")}</p>}
      </div>

      {target.script && <ScriptCard facts={target.script.facts} first={target.script.tongue} voicemail={outcome === "voicemail" || outcome === "no_answer" || outcome === null} />}

      <div>
        <p className="mb-2 text-[13px] font-medium text-ink-2">{t("How did it go?", "Comment ça s'est passé ?")}</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("How did it go?", "Comment ça s'est passé ?")}>
          {OUTCOMES.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={outcome === o.id} onClick={() => pick(o.id)} className={cx("h-9 rounded-full px-4 text-[13.5px] font-medium", outcome === o.id ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]")}>
              {t(o.name)}
            </button>
          ))}
        </div>
      </div>

      {choice?.again && (
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-2">{t("Call again", "Rappeler")}</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("Call again", "Rappeler")}>
            {LATER.map((option, i) => (
              <button key={option.label.en} type="button" role="radio" aria-checked={later === i} onClick={() => setLater(i)} className={cx("h-8 rounded-full px-3.5 text-[13px] font-medium", later === i ? "bg-white/[0.2] text-ink" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.11]")}>
                {t(option.label)}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={later === null} onClick={() => setLater(null)} className={cx("h-8 rounded-full px-3.5 text-[13px] font-medium", later === null ? "bg-white/[0.2] text-ink" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.11]")}>
              {t("No reminder", "Pas de rappel")}
            </button>
          </div>
        </div>
      )}

      {outcome === "booked" && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-2">
            {t("Meeting on", "Rendez-vous le")}
            <Input type="datetime-local" value={meeting} onChange={(e) => setMeeting(e.target.value)} className="h-10 w-[220px]!" />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-2">
            {t("For", "Durée")}
            <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="w-[120px]!">
              {LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </Select>
          </label>
          <p className="basis-full text-[12.5px] text-muted">{t("It goes into your calendar.", "Il s'ajoute à votre calendrier.")}</p>
        </div>
      )}

      <Textarea rows={2} value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} placeholder={t("What was said, what comes next.", "Ce qui a été dit, la suite.")} aria-label={t("Notes on the call", "Notes sur l'appel")} />

      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div>
        <Button variant="primary" disabled={pending || !outcome || talking} onClick={save}>
          {pending ? t("Saving…", "Enregistrement…") : t("Save the call", "Enregistrer l'appel")}
        </Button>
      </div>
    </div>
  );
}
