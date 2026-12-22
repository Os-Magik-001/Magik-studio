"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Clock } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Textarea, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { useHydrated } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { localeOf } from "@/lib/i18n";
import { lengthLabel } from "@/lib/shoots/booking";
import { bookShoot } from "@/app/actions/shoot-booking";

const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Pick a day, pick a time, then which videos and where. Times are shown on the client's own clock.
export function ShootPicker({
  crew,
  minutes,
  slots,
  videos,
  address,
}: {
  crew: { id: string; name: string };
  minutes: number;
  slots: number[];
  videos: { id: string; title: string }[];
  address: string;
}) {
  const hydrated = useHydrated();
  const t = useT();
  const locale = localeOf(t.lang);
  const [day, setDay] = useState<string | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const days = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const slot of slots) map.set(dayKey(slot), [...(map.get(dayKey(slot)) ?? []), slot]);
    return [...map.entries()];
  }, [slots]);
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ") : "";
  const dayLabel = (ms: number) => new Date(ms).toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" });
  const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const shownDay = day ?? days[0]?.[0] ?? null;
  const length = t(lengthLabel(minutes));

  const head = (
    <p className="mb-4 flex items-center gap-2 text-[13.5px] text-muted">
      <Clock size={14} aria-hidden /> {t(`${length} with ${crew.name}`, `${length} avec ${crew.name}`)}
    </p>
  );

  if (!hydrated) return <div className="min-h-[260px]">{head}</div>;

  if (!days.length) {
    return (
      <div>
        {head}
        <p className="text-[14px] text-ink-2">{t(`${crew.name} has no free time in the next days. Check back soon, or write to the studio.`, `${crew.name} n'a aucune plage libre ces prochains jours. Revenez bientôt, ou écrivez au studio.`)}</p>
      </div>
    );
  }

  if (start !== null) {
    return (
      <div>
        {head}
        <button type="button" onClick={() => setStart(null)} className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-2 hover:text-ink">
          <ArrowLeft size={14} aria-hidden /> {dayLabel(start)} {t("at", "à")} {timeLabel(start)}
        </button>
        <ActionForm action={bookShoot} className="flex flex-col gap-4">
          <input type="hidden" name="crew" value={crew.id} />
          <input type="hidden" name="start" value={start} />
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-ink-2">{t("Videos to film", "Vidéos à filmer")}</legend>
            <ul className="flex flex-col gap-2">
              {videos.map((v) => (
                <li key={v.id}>
                  <label className="flex items-center gap-2.5 text-[14px] text-ink">
                    <input type="checkbox" name="video" value={v.id} defaultChecked className="h-4 w-4 accent-[var(--accent)]" />
                    {v.title}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <Field label={t("Address of the shoot", "Adresse du tournage")}>
            <Input name="location" required maxLength={300} defaultValue={address} autoComplete="street-address" />
          </Field>
          <Field label={t(`Anything ${crew.name} should know? (optional)`, `Quelque chose à dire à ${crew.name} ? (facultatif)`)} hint={t("Parking, door code, who to ask for…", "Stationnement, code de porte, qui demander…")}>
            <Textarea name="note" rows={2} maxLength={1000} />
          </Field>
          <div>
            <SubmitButton pendingText={t("Booking…", "Réservation…")}>{t("Book this shoot", "Réserver ce tournage")}</SubmitButton>
          </div>
        </ActionForm>
      </div>
    );
  }

  return (
    <div>
      {head}
      <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label={t("Day", "Jour")}>
        {days.map(([key, times]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={key === shownDay}
            onClick={() => setDay(key)}
            className={cx("flex h-[58px] shrink-0 flex-col items-center justify-center rounded-[14px] px-4 text-[13px] font-medium", key === shownDay ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]")}
          >
            <span>{new Date(times[0]).toLocaleDateString(locale, { weekday: "short" })}</span>
            <span className="text-[15px] font-semibold">{new Date(times[0]).toLocaleDateString(locale, { day: "numeric", month: "short" })}</span>
          </button>
        ))}
      </div>
      <div role="group" aria-label={t("Free times", "Heures libres")} className="grid grid-cols-3 gap-2 @min-[34rem]:grid-cols-5">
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
