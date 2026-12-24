"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Clock, MessageCircle, Phone, PhoneCall, PhoneIncoming } from "lucide-react";
import { Input, Textarea, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { LocalDate, useHydrated } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { shownPhone } from "@/components/phone/card-parts";
import { TOPIC_DRAWN } from "@/components/service/drawn";
import type { ClientService } from "@/lib/service/data";
import { TOPICS, slotsToAsk, type Slot, type Topic } from "@/lib/service/queue";
import { TOPIC } from "@/lib/service/words";
import { localeOf } from "@/lib/i18n";
import { askForCall, cancelCall } from "@/app/actions/service";

// A client's way to the studio: they say what it's about and when to call, then see when the
// studio calls.
export function AskCall({ data, studio }: { data: ClientService; studio: string }) {
  const t = useT();
  const [changing, setChanging] = useState(false);
  const open = data.open;
  return (
    <div className="crm">
      <div aria-hidden className="crm-light" />
      <div className="mx-auto w-full max-w-[760px] py-4">{open && !changing ? <Coming open={open} phone={data.phone} studio={studio} onChange={() => setChanging(true)} /> : <Form data={data} onDone={() => setChanging(false)} onBack={open ? () => setChanging(false) : undefined} />}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {data.studioPhone && (
            <a href={`tel:${data.studioPhone}`} className="crm-chip h-13! px-6!">
              <Phone size={19} aria-hidden /> {shownPhone(data.studioPhone)}
            </a>
          )}
          <Link href="/help" className="crm-chip h-13! px-6!">
            <MessageCircle size={19} aria-hidden /> {t("Write to us", "Nous écrire")}
          </Link>
        </div>
      </div>
    </div>
  );
}

// The call on its way.
function Coming({ open, phone, studio, onChange }: { open: NonNullable<ClientService["open"]>; phone: string | null; studio: string; onChange: () => void }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // A time gone by: they're about to be called.
  const ready = useHydrated();
  const later = open.callAt && (!ready || Date.parse(open.callAt) > new Date().getTime()) ? open.callAt : null;
  return (
    <section role="status" className="lg flex flex-col items-center rounded-[36px] px-6 py-12 text-center" style={{ "--tint": "#30d158" } as React.CSSProperties}>
      <span className="crm-face is-ringing" style={{ width: 96, height: 96, backgroundColor: "#2ac552" }} aria-hidden>
        <PhoneIncoming size={42} />
      </span>
      <h1 className="mt-8 text-[clamp(30px,6cqw,42px)] leading-[1.08] font-bold tracking-[-0.034em] text-balance text-ink">{later ? t("We'll call you", "On vous appelle") : t("We're calling you soon", "On vous appelle bientôt")}</h1>
      {later && (
        <p className="mt-2 text-[24px] leading-snug font-semibold text-accent first-letter:uppercase">
          <LocalDate value={later} preset="when" />
        </p>
      )}
      <p className="mt-3 text-[18px] text-ink-2">{[open.topic ? t(TOPIC[open.topic]) : studio, shownPhone(phone)].filter(Boolean).join(" · ")}</p>
      {error && (
        <p role="alert" className="mt-4 text-[16px] text-danger">
          {error}
        </p>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onChange} className="crm-chip h-13! px-6!">
          {open.mine ? t("Change", "Modifier") : t("I need you sooner", "J'ai besoin de vous avant")}
        </button>
        {open.mine && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const answer = await cancelCall();
                setError(answer.error ?? null);
              })
            }
            className="crm-chip h-13! px-6! text-danger!"
          >
            {t("Cancel the call", "Annuler l'appel")}
          </button>
        )}
      </div>
    </section>
  );
}

function Form({ data, onDone, onBack }: { data: ClientService; onDone: () => void; onBack?: () => void }) {
  const t = useT();
  const ready = useHydrated();
  const [topic, setTopic] = useState<Topic | null>(data.open?.topic ?? null);
  // null: as soon as possible.
  const [at, setAt] = useState<number | null>(null);
  const [phone, setPhone] = useState(shownPhone(data.phone) ?? "");
  const [note, setNote] = useState(data.open?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // By their own clock.
  const slots = ready ? slotsToAsk(new Date()) : [];
  const word = (s: Slot) => {
    const half = s.half === "morning" ? t("morning", "matin") : t("afternoon", "après-midi");
    if (s.day === "today") return t("This afternoon", "Cet après-midi");
    if (s.day === "tomorrow") return t(`Tomorrow ${half}`, `Demain ${half}`);
    const name = s.at.toLocaleDateString(localeOf(t.lang), { weekday: "long" });
    return `${name[0].toUpperCase()}${name.slice(1)} ${half}`;
  };
  const send = () =>
    start(async () => {
      if (!topic) return;
      const answer = await askForCall({ topic, note, phone, at: at === null ? null : new Date(at).toISOString() });
      if (answer.error) return setError(answer.error);
      onDone();
    });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <header className="mb-7 text-center">
        <h1 className="text-[clamp(32px,6.4cqw,46px)] leading-[1.06] font-bold tracking-[-0.036em] text-balance text-ink">{t("Need us? We'll call you", "Besoin de nous ? On vous appelle")}</h1>
        <p className="mt-2 text-[19px] text-ink-2">{t("What is it about?", "C'est à quel sujet ?")}</p>
      </header>
      <div className="grid grid-cols-2 gap-3 @min-[40rem]:grid-cols-5" role="radiogroup" aria-label={t("What is it about?", "C'est à quel sujet ?")}>
        {TOPICS.map((x) => (
          <button key={x} type="button" role="radio" aria-checked={topic === x} onClick={() => setTopic(x)} className={cx("call-how min-h-[124px]!", x === "other" && "col-span-2 @min-[40rem]:col-span-1")}>
            <IconChip {...TOPIC_DRAWN[x]} size={42} />
            <span>{t(TOPIC[x])}</span>
          </button>
        ))}
      </div>
      {topic && (
        <section className="lg crm-pane mt-5 animate-rise-in">
          <h2 className="crm-h3">{t("When?", "Quand ?")}</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={t("When?", "Quand ?")}>
            <button type="button" role="radio" aria-checked={at === null} onClick={() => setAt(null)} className={cx("crm-chip", at === null && "is-on")}>
              <PhoneCall size={17} aria-hidden /> {t("As soon as possible", "Dès que possible")}
            </button>
            {slots.map((s) => (
              <button key={s.at.getTime()} type="button" role="radio" aria-checked={at === s.at.getTime()} onClick={() => setAt(s.at.getTime())} className={cx("crm-chip", at === s.at.getTime() && "is-on")}>
                <Clock size={17} aria-hidden /> {word(s)}
              </button>
            ))}
          </div>
          <h2 className="crm-h3 mt-6">{t("Your number", "Votre numéro")}</h2>
          <Input type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="514 555-0199" aria-label={t("Your number", "Votre numéro")} className="mt-3 h-[54px] max-w-[320px] rounded-full! px-5! text-[19px]!" />
          <h2 className="crm-h3 mt-6">
            {t("A word on it", "Un mot là-dessus")} <span className="font-normal text-muted">{t("(optional)", "(facultatif)")}</span>
          </h2>
          <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label={t("A word on it", "Un mot là-dessus")} className="mt-3" />
          {error && (
            <p role="alert" className="mt-4 text-[16px] text-danger">
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending} className="call-save flex-1 @min-[40rem]:flex-none">
              <Phone size={20} fill="currentColor" strokeWidth={0} aria-hidden /> {pending ? t("Sending…", "Envoi…") : t("Call me", "Appelez-moi")}
            </button>
            {onBack && (
              <button type="button" onClick={onBack} className="px-2 text-[16px] font-medium text-muted hover:text-ink">
                {t("Back", "Retour")}
              </button>
            )}
          </div>
        </section>
      )}
    </form>
  );
}
