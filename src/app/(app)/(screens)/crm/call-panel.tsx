"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, ChevronRight, Copy, Phone } from "lucide-react";
import { Button, Input, Select, Textarea, cx } from "@/components/ui";
import { useHydrated } from "@/components/local-date";
import { callScript, type ScriptFacts, type Tongue } from "@/lib/crm/script";
import { LENGTHS, OUTCOMES, dialable, type Outcome } from "@/lib/crm/types";
import { logCall } from "@/app/actions/crm";

// `script`: what is known about the contact, and the language they speak; the panel writes the
// script from it.
export type CallTarget = { id: string; name: string; business: string | null; phone: string | null; script?: { facts: ScriptFacts; tongue: Tongue } | null };

const LATER: { label: string; at: () => Date }[] = [
  { label: "In 2 hours", at: () => new Date(Date.now() + 2 * 3_600_000) },
  { label: "Tomorrow", at: () => atNine(1) },
  { label: "In 3 days", at: () => atNine(3) },
  { label: "Next week", at: () => atNine(7) },
];
function atNine(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 30, 0, 0);
  return d;
}
// The value a date-and-time field takes, in the person's own time.
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// What to say, in a few lines written for this contact. It can be folded away, and read in
// English or in French.
function ScriptCard({ facts, first, voicemail }: { facts: ScriptFacts; first: Tongue; voicemail: boolean }) {
  const [tongue, setTongue] = useState<Tongue>(first);
  const [open, setOpen] = useState(true);
  // Times in it are the caller's own: written once the page runs in their browser.
  const ready = useHydrated();
  if (!ready) return null;
  const script = callScript(facts, tongue);
  return (
    <section className="rounded-[14px] bg-white/[0.04] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" aria-label="Call script">
      <div className="flex items-center gap-2 px-3.5 py-2.5">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex flex-1 items-center gap-1.5 text-left text-[13px] font-semibold text-ink">
          {open ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />} Your script
        </button>
        <div className="inline-flex rounded-full bg-white/[0.07] p-[2px]" role="radiogroup" aria-label="Language of the script">
          {(["en", "fr"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tongue === t} onClick={() => setTongue(t)} className={cx("h-6 rounded-full px-2.5 text-[11.5px] font-semibold uppercase", tongue === t ? "bg-white/[0.18] text-ink" : "text-muted hover:text-ink")}>
              {t}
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

// One call, from start to finish: tap the number (the phone or the computer dials it), the
// timer runs, then say how it went, when to call again, and what was said. Saving writes the
// call down and moves the contact along.
export function CallPanel({ target, onSaved }: { target: CallTarget; onSaved?: () => void }) {
  const number = dialable(target.phone);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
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

  const choice = OUTCOMES.find((o) => o.id === outcome) ?? null;
  const pick = (id: Outcome) => {
    stopped.current = true;
    setOutcome(id);
    setError(null);
  };
  const save = () =>
    start(async () => {
      if (!outcome) return setError("Pick how the call went.");
      const answer = await logCall({
        leadId: target.id,
        outcome,
        seconds,
        notes,
        followUpAt: choice?.again && later !== null ? LATER[later].at().toISOString() : null,
        meeting: outcome === "booked" ? { startsAt: new Date(meeting).toISOString(), minutes } : null,
      });
      if (answer.error) return setError(answer.error);
      setSaved(true);
      onSaved?.();
    });

  if (saved) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-[14px] bg-success-soft px-4 py-3 text-[13.5px] font-medium text-success">
        <Check size={15} aria-hidden /> Call saved{choice?.again && later !== null ? `. Next call: ${LATER[later].label.toLowerCase()}.` : "."}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-[18px] bg-white/[0.045] p-4">
      <div className="flex flex-wrap items-center gap-3">
        {number ? (
          <a
            href={`tel:${number}`}
            onClick={() => {
              stopped.current = false;
              setStartedAt(Date.now());
            }}
            className="inline-flex h-12 items-center gap-2.5 rounded-full bg-success px-6 text-[15.5px] font-semibold text-success-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-110 active:scale-[0.98]"
          >
            <Phone size={18} aria-hidden /> Call {target.phone}
          </a>
        ) : (
          <p className="text-[13.5px] text-warning">No phone number yet. Add one to call.</p>
        )}
        {number && (
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(number).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 text-[13px] font-medium text-ink-2 hover:bg-white/[0.12]"
          >
            {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? "Copied" : "Copy number"}
          </button>
        )}
        {startedAt !== null && (
          <span className="font-mono text-[15px] text-ink tabular-nums" aria-label="Call time">
            {clock(seconds)}
          </span>
        )}
      </div>

      {target.script && <ScriptCard facts={target.script.facts} first={target.script.tongue} voicemail={outcome === "voicemail" || outcome === "no_answer" || outcome === null} />}

      <div>
        <p className="mb-2 text-[13px] font-medium text-ink-2">How did it go?</p>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How did it go?">
          {OUTCOMES.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={outcome === o.id} onClick={() => pick(o.id)} className={cx("h-9 rounded-full px-4 text-[13.5px] font-medium", outcome === o.id ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]")}>
              {o.name}
            </button>
          ))}
        </div>
      </div>

      {choice?.again && (
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-2">Call again</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Call again">
            {LATER.map((l, i) => (
              <button key={l.label} type="button" role="radio" aria-checked={later === i} onClick={() => setLater(i)} className={cx("h-8 rounded-full px-3.5 text-[13px] font-medium", later === i ? "bg-white/[0.2] text-ink" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.11]")}>
                {l.label}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={later === null} onClick={() => setLater(null)} className={cx("h-8 rounded-full px-3.5 text-[13px] font-medium", later === null ? "bg-white/[0.2] text-ink" : "bg-white/[0.06] text-ink-2 hover:bg-white/[0.11]")}>
              No reminder
            </button>
          </div>
        </div>
      )}

      {outcome === "booked" && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-2">
            Meeting on
            <Input type="datetime-local" value={meeting} onChange={(e) => setMeeting(e.target.value)} className="h-10 w-[220px]!" />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-2">
            For
            <Select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="w-[120px]!">
              {LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </Select>
          </label>
          <p className="basis-full text-[12.5px] text-muted">It goes into your calendar.</p>
        </div>
      )}

      <Textarea rows={2} value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} placeholder="What was said, what comes next." aria-label="Notes on the call" />

      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div>
        <Button variant="primary" disabled={pending || !outcome} onClick={save}>
          {pending ? "Saving…" : "Save the call"}
        </Button>
      </div>
    </div>
  );
}
