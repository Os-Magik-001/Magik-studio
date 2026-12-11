"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select } from "@/components/ui";
import { Field } from "@/components/field";
import { Switch } from "@/components/switch";
import { useHydrated } from "@/components/local-date";
import { DAYS, DAY_NAME, LENGTHS, clock, type BookingCalendar, type Day } from "@/lib/crm/types";
import { saveBookingCalendar } from "@/app/actions/crm";
import { CopyLink } from "../tools";

// The link, what people book, how long, and the hours of each day.
export function BookingForm({ calendar, origin, isNew }: { calendar: BookingCalendar; origin: string; isNew: boolean }) {
  const [active, setActive] = useState(calendar.active);
  const [slug, setSlug] = useState(calendar.slug);
  const [days, setDays] = useState<Record<Day, boolean>>(() => Object.fromEntries(DAYS.map((d) => [d, !!calendar.hours[d]])) as Record<Day, boolean>);
  const hydrated = useHydrated();
  // The seller's own time zone: their hours mean what their clock says.
  const zone = hydrated ? Intl.DateTimeFormat().resolvedOptions().timeZone : calendar.timezone;
  return (
    <ActionForm action={saveBookingCalendar} className="flex flex-col gap-5">
      <input type="hidden" name="timezone" value={zone || calendar.timezone || "America/Toronto"} />
      <input type="hidden" name="active" value={active ? "1" : "0"} />
      <div className="flex items-center gap-3">
        <Switch checked={active} onChange={setActive} label="Open my booking link" />
        <span className="text-[14px] font-medium text-ink">{active ? "Your link is open" : "Your link is closed"}</span>
      </div>

      {!isNew && calendar.active && <CopyLink url={`${origin}/book/${calendar.slug}`} />}

      <div className="grid gap-4 @min-[40rem]:grid-cols-2">
        <Field label="Your link ends with" hint={`${origin.replace(/^https?:\/\//, "")}/book/${slug || "your-name"}`}>
          <Input name="slug" required maxLength={40} value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))} className="font-mono text-[13px]" />
        </Field>
        <Field label="What people book">
          <Input name="title" required maxLength={80} defaultValue={calendar.title} />
        </Field>
        <Field label="Length of a call">
          <Select name="minutes" defaultValue={calendar.minutes}>
            {LENGTHS.map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Earliest">
            <Select name="notice" defaultValue={calendar.noticeHours}>
              {[0, 2, 4, 12, 24, 48].map((h) => (
                <option key={h} value={h}>
                  {h === 0 ? "Right away" : `${h} hours ahead`}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Up to">
            <Select name="ahead" defaultValue={calendar.daysAhead}>
              {[7, 14, 21, 30, 60].map((d) => (
                <option key={d} value={d}>
                  {d} days ahead
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-[13px] font-medium text-ink-2">The hours you take calls {zone && <span className="font-normal text-muted">({zone.replace(/_/g, " ")} time)</span>}</legend>
        <ul className="flex flex-col gap-2">
          {DAYS.map((day) => (
            <li key={day} className="flex flex-wrap items-center gap-3">
              <label className="flex w-[130px] items-center gap-2.5 text-[14px] text-ink">
                <input type="checkbox" name={`${day}On`} value="1" checked={days[day]} onChange={(e) => setDays({ ...days, [day]: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
                {DAY_NAME[day]}
              </label>
              {days[day] ? (
                <span className="flex items-center gap-2 text-[13px] text-muted">
                  <Input type="time" name={`${day}From`} aria-label={`${DAY_NAME[day]} from`} defaultValue={clock(calendar.hours[day]?.[0] ?? 540)} step={900} className="h-9 w-[120px]! text-[13px]" />
                  to
                  <Input type="time" name={`${day}To`} aria-label={`${DAY_NAME[day]} to`} defaultValue={clock(calendar.hours[day]?.[1] ?? 1020)} step={900} className="h-9 w-[120px]! text-[13px]" />
                </span>
              ) : (
                <span className="text-[13px] text-muted">Off</span>
              )}
            </li>
          ))}
        </ul>
      </fieldset>

      <div>
        <SubmitButton pendingText="Saving…">Save</SubmitButton>
      </div>
    </ActionForm>
  );
}
