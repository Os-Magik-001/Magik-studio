"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { ArrowLeft, CalendarCheck, Clock } from "lucide-react";
import { Button, Input, Textarea, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { useHydrated } from "@/components/local-date";
import { bookCall } from "@/app/actions/crm";

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");

// Pick a day, pick a time, say who you are. Times are shown on the visitor's own clock.
export function Picker({ slug, title, minutes, seller, studio, slots }: { slug: string; title: string; minutes: number; seller: string; studio: string; slots: number[] }) {
  const hydrated = useHydrated();
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [state, formAction, pending] = useActionState(bookCall, {});
  const days = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const t of slots) map.set(dayKey(t), [...(map.get(dayKey(t)) ?? []), t]);
    return [...map.entries()];
  }, [slots]);
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ") : "";
  const dayLabel = (t: number, long = false) => new Date(t).toLocaleDateString(undefined, long ? { weekday: "long", month: "long", day: "numeric" } : { weekday: "short", day: "numeric", month: "short" });
  const timeLabel = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const shownDay = day ?? days[0]?.[0] ?? null;
  const booked = state.ok && state.data?.start ? Number(state.data.start) : null;

  const head = (
    <header className="mb-6">
      <p className="kicker">{studio}</p>
      <h1 className="mt-1.5 font-display text-[28px] leading-tight font-semibold tracking-[-0.02em] text-ink">{title}</h1>
      <p className="mt-1.5 flex items-center gap-2 text-[14px] text-muted">
        <Clock size={14} aria-hidden /> {minutes} minutes with {seller}
      </p>
    </header>
  );

  if (booked) {
    const ics = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//${studio}//Booking//EN\r\nBEGIN:VEVENT\r\nUID:${booked}-${slug}\r\nDTSTAMP:${stamp(booked)}\r\nDTSTART:${stamp(booked)}\r\nDTEND:${stamp(booked + minutes * 60_000)}\r\nSUMMARY:${title} with ${seller}\r\nEND:VEVENT\r\nEND:VCALENDAR`;
    return (
      <div className="flex flex-1 flex-col items-start justify-center py-8">
        <CalendarCheck size={34} className="text-success" aria-hidden />
        <h1 className="mt-4 font-display text-[28px] font-semibold tracking-[-0.02em] text-ink">You’re booked.</h1>
        <p className="mt-2 text-[16px] text-ink-2">
          {dayLabel(booked, true)} at {timeLabel(booked)}, {minutes} minutes with {seller}.
        </p>
        <p className="mt-1 text-[14px] text-muted">{seller} will call the number you gave.</p>
        <a href={`data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`} download="call.ics" className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-white/[0.1] px-5 text-[14.5px] font-medium text-ink hover:bg-white/[0.15]">
          Add it to my calendar
        </a>
      </div>
    );
  }

  if (!hydrated) return <div className="min-h-[420px]">{head}</div>;

  if (!days.length) {
    return (
      <div className="min-h-[300px]">
        {head}
        <p className="text-[15px] text-ink-2">No free time in the next days. Check back soon, or reach {studio} directly.</p>
      </div>
    );
  }

  if (start !== null) {
    return (
      <div>
        {head}
        <button type="button" onClick={() => setStart(null)} className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-2 hover:text-ink">
          <ArrowLeft size={14} aria-hidden /> {dayLabel(start, true)} at {timeLabel(start)}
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
          <Field label="First name">
            <Input name="firstName" required maxLength={80} autoComplete="given-name" autoFocus />
          </Field>
          <Field label="Last name">
            <Input name="lastName" maxLength={80} autoComplete="family-name" />
          </Field>
          <Field label="Phone" hint={`${seller} calls this number.`}>
            <Input name="phone" type="tel" inputMode="tel" required maxLength={40} autoComplete="tel" />
          </Field>
          <Field label="Email">
            <Input name="email" type="email" required maxLength={200} autoComplete="email" />
          </Field>
          <Field label="Anything to know before the call? (optional)" className="sm:col-span-2">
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
              {pending ? "Booking…" : "Book this time"}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div>
      {head}
      <div className="-mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Day">
        {days.map(([key, times]) => (
          <button key={key} type="button" role="tab" aria-selected={key === shownDay} onClick={() => setDay(key)} className={cx("flex h-[58px] shrink-0 flex-col items-center justify-center rounded-[14px] px-4 text-[13px] font-medium", key === shownDay ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]")}>
            <span>{new Date(times[0]).toLocaleDateString(undefined, { weekday: "short" })}</span>
            <span className="text-[15px] font-semibold">{new Date(times[0]).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {(days.find(([key]) => key === shownDay)?.[1] ?? []).map((t) => (
          <button key={t} type="button" onClick={() => setStart(t)} className="h-11 rounded-[12px] bg-white/[0.07] text-[14.5px] font-medium text-ink hover:bg-white/[0.14]">
            {timeLabel(t)}
          </button>
        ))}
      </div>
      <p className="mt-4 text-[12.5px] text-muted">Times are shown in your time ({zone}).</p>
    </div>
  );
}
