"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select } from "@/components/ui";
import { Field } from "@/components/field";
import { Switch } from "@/components/switch";
import { useHydrated } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { DAYS, DAY_NAME, clock, type Day } from "@/lib/crm/types";
import { DAYS_AHEAD, NOTICE_HOURS, SHOOT_LENGTHS, lengthLabel, type ShootCalendar } from "@/lib/shoots/booking";
import { saveShootCalendar } from "@/app/actions/shoot-booking";

// Whether clients can book the videographer, how long a shoot is, and the hours of each day.
export function AvailabilityForm({ calendar }: { calendar: ShootCalendar }) {
  const t = useT();
  const [active, setActive] = useState(calendar.active);
  const [days, setDays] = useState<Record<Day, boolean>>(() => Object.fromEntries(DAYS.map((d) => [d, !!calendar.hours[d]])) as Record<Day, boolean>);
  const hydrated = useHydrated();
  // The videographer's own time zone: their hours mean what their clock says.
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone : calendar.timezone;
  return (
    <ActionForm action={saveShootCalendar} className="flex flex-col gap-5">
      <input type="hidden" name="timezone" value={zone || calendar.timezone || "America/Toronto"} />
      <input type="hidden" name="active" value={active ? "1" : "0"} />
      <div className="flex items-center gap-3">
        <Switch checked={active} onChange={setActive} label={t("Clients can book me", "Les clients peuvent me réserver")} />
        <span className="text-[14px] font-medium text-ink">{active ? t("Clients can book you", "Les clients peuvent vous réserver") : t("Clients can't book you", "Les clients ne peuvent pas vous réserver")}</span>
      </div>

      <div className="grid gap-4 @min-[40rem]:grid-cols-3">
        <Field label={t("Length of a shoot", "Durée d'un tournage")}>
          <Select name="minutes" defaultValue={calendar.minutes}>
            {SHOOT_LENGTHS.map((m) => (
              <option key={m} value={m}>
                {t(lengthLabel(m))}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Earliest", "Au plus tôt")} hint={t("Clients can also cancel until then.", "Les clients peuvent aussi annuler jusque-là.")}>
          <Select name="notice" defaultValue={calendar.noticeHours}>
            {NOTICE_HOURS.map((h) => (
              <option key={h} value={h}>
                {h === 168 ? t("1 week ahead", "1 semaine avant") : t(`${h} hours ahead`, `${h} heures avant`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Up to", "Jusqu'à")}>
          <Select name="ahead" defaultValue={calendar.daysAhead}>
            {DAYS_AHEAD.map((d) => (
              <option key={d} value={d}>
                {t(`${d} days`, `${d} jours`)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <fieldset>
        <legend className="mb-2 text-[13px] font-medium text-ink-2">
          {t("The hours you film", "Vos heures de tournage")} {zone && <span className="font-normal text-muted">({t(`${zone.replace(/_/g, " ")} time`, `heure de ${zone.split("/").pop()!.replace(/_/g, " ")}`)})</span>}
        </legend>
        <ul className="flex flex-col gap-2">
          {DAYS.map((day) => (
            <li key={day} className="flex flex-wrap items-center gap-3">
              <label className="flex w-[130px] items-center gap-2.5 text-[14px] text-ink">
                <input type="checkbox" name={`${day}On`} value="1" checked={days[day]} onChange={(e) => setDays({ ...days, [day]: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
                {t(DAY_NAME[day])}
              </label>
              {days[day] ? (
                <span className="flex items-center gap-2 text-[13px] text-muted">
                  <Input type="time" name={`${day}From`} aria-label={t(`${DAY_NAME[day].en} from`, `${DAY_NAME[day].fr}, de`)} defaultValue={clock(calendar.hours[day]?.[0] ?? 540)} step={900} className="h-9 w-[120px]! text-[13px]" />
                  {t("to", "à")}
                  <Input type="time" name={`${day}To`} aria-label={t(`${DAY_NAME[day].en} to`, `${DAY_NAME[day].fr}, à`)} defaultValue={clock(calendar.hours[day]?.[1] ?? 1020)} step={900} className="h-9 w-[120px]! text-[13px]" />
                </span>
              ) : (
                <span className="text-[13px] text-muted">{t("Off", "Fermé")}</span>
              )}
            </li>
          ))}
        </ul>
      </fieldset>

      <div>
        <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{t("Save", "Enregistrer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}
