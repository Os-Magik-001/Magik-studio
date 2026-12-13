"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { ArrowLeft, CalendarCheck, Clock } from "lucide-react";
import { Button, Input, Textarea, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { useHydrated } from "@/components/local-date";
import { bookCall } from "@/app/actions/crm";
import { useT } from "@/components/i18n";
import { localeOf } from "@/lib/i18n";

const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

// Pick a day, pick a time, say who you are. Times are shown on the visitor's own clock.
export function Picker({ slug, title, minutes, seller, studio, slots }: { slug: string; title: string; minutes: number; seller: string; studio: string; slots: number[] }) {
  const hydrated = useHydrated();
  const t = useT();
  const locale = localeOf(t.lang);
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [state, formAction, pending] = useActionState(bookCall, {});
  const days = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const slot of slots) map.set(dayKey(slot), [...(map.get(dayKey(slot)) ?? []), slot]);
    return [...map.entries()];
  }, [slots]);
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ") : "";
  const dayLabel = (ms: number, long = false) => new Date(ms).toLocaleDateString(locale, long ? { weekday: "long", month: "long", day: "numeric" } : { weekday: "short", day: "numeric", month: "short" });
  const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const shownDay = day ?? days[0]?.[0] ?? null;
  const booked = state.ok && state.data?.start ? Number(state.data.start) : null;

  const head = (
    <header className="mb-6">
      <p className="kicker">{studio}</p>
      <h1 className="mt-1.5 font-display text-[28px] leading-tight font-semibold tracking-[-0.02em] text-ink">{title}</h1>
      <p className="mt-1.5 flex items-center gap-2 text-[14px] text-muted">
        <Clock size={14} aria-hidden /> {t(`${minutes} minutes with ${seller}`, `${minutes} minutes avec ${seller}`)}
      </p>
    </header>
  );

  if (booked) {
    const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//${studio}//Booking//EN\r\nBEGIN:VEVENT\r\nUID:${booked}-${slug}\r\nDTSTAMP:${stamp(booked)}\r\nDTSTART:${stamp(booked)}\r\nDTEND:${stamp(booked + minutes * 60_000)}\r\nSUMMARY:${title} ${t("with", "avec")} ${seller}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
    return (
      <div className="flex flex-1 flex-col items-start justify-center py-8">
        <CalendarCheck size={34} className="text-success" aria-hidden />
        <h1 className="mt-4 font-display text-[28px] font-semibold tracking-[-0.02em] text-ink">{t("You’re booked.", "C’est réservé.")}</h1>
        <p className="mt-2 text-[16px] text-ink-2">
          {t(`${dayLabel(booked, true)} at ${timeLabel(booked)}, ${minutes} minutes with ${seller}.`, `${dayLabel(booked, true)} à ${timeLabel(booked)}, ${minutes} minutes avec ${seller}.`)}
        </p>
        <p className="mt-1 text-[14px] text-muted">{t(`${seller} will call the number you gave.`, `${seller} vous appellera au numéro donné.`)}</p>
        <a href={`data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`} download="call.ics" className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-white/[0.1] px-5 text-[14.5px] font-medium text-ink hover:bg-white/[0.15]">
          {t("Add it to my calendar", "Ajouter à mon calendrier")}
        </a>
      </div>
    );
  }

  if (!hydrated) return <div className="min-h-[420px]">{head}</div>;

  if (!days.length) {
    return (
      <div className="min-h-[300px]">
        {head}
        <p className="text-[15px] text-ink-2">{t(`No free time in the next days. Check back soon, or reach ${studio} directly.`, `Aucune plage libre ces prochains jours. Revenez bientôt, ou joignez ${studio} directement.`)}</p>
      </div>
    );
  }

  if (start !== null) {
    return (
      <div>
        {head}
        <button type="button" onClick={() => setStart(null)} className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-2 hover:text-ink">
          <ArrowLeft size={14} aria-hidden /> {dayLabel(start, true)} {t("at", "à")} {timeLabel(start)}
        </button>
        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            startTransition(() => formAction(data));
          }}
          className="grid gap-4 sm:grid-cols-2"
        >
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="start" value={start} />
          <Field label={t("First name", "Prénom")}>
            <Input name="firstName" required maxLength={80} autoComplete="given-name" autoFocus />
          </Field>
          <Field label={t("Last name", "Nom")}>
            <Input name="lastName" maxLength={80} autoComplete="family-name" />
          </Field>
          <Field label={t("Phone", "Téléphone")} hint={t(`${seller} calls this number.`, `${seller} appellera ce numéro.`)}>
            <Input name="phone" type="tel" inputMode="tel" required maxLength={40} autoComplete="tel" />
          </Field>
          <Field label={t("Email", "Courriel")}>
            <Input name="email" type="email" required maxLength={200} autoComplete="email" />
          </Field>
          <Field label={t("Anything to know before the call? (optional)", "Quelque chose à savoir avant l'appel ? (facultatif)")} className="sm:col-span-2">
            <Textarea name="note" rows={2} maxLength={1000} />
          </Field>
          {/* Bots fill every field; people never see this one. */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label>
              Website <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          {state.error && (
            <p role="alert" className="text-[13.5px] text-danger sm:col-span-2">
              {state.error}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" disabled={pending} className="h-12 px-7 text-[15px]">
              {pending ? t("Booking…", "Réservation…") : t("Book this time", "Réserver cette plage")}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div>
      {head}
      <div className="-mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t("Day", "Jour")}>
        {days.map(([key, times]) => (
          <button key={key} type="button" role="tab" aria-selected={key === shownDay} onClick={() => setDay(key)} className={cx("flex h-[58px] shrink-0 flex-col items-center justify-center rounded-[14px] px-4 text-[13px] font-medium", key === shownDay ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]")}>
            <span>{new Date(times[0]).toLocaleDateString(locale, { weekday: "short" })}</span>
            <span className="text-[15px] font-semibold">{new Date(times[0]).toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {(days.find(([key]) => key === shownDay)?.[1] ?? []).map((slot) => (
          <button key={slot} type="button" onClick={() => setStart(slot)} className="h-11 rounded-[12px] bg-white/[0.07] text-[14.5px] font-medium text-ink hover:bg-white/[0.14]">
            {timeLabel(slot)}
          </button>
        ))}
      </div>
      <p className="mt-4 text-[12.5px] text-muted">{t(`Times are shown in your time (${zone}).`, `Heures affichées selon votre fuseau (${zone}).`)}</p>
    </div>
  );
}
