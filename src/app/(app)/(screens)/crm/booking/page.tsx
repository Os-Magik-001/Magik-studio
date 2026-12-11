import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { displayName } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { Card, CardHeader } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { bookingCalendar, crmViewer, slugOf } from "@/lib/crm/data";
import type { BookingCalendar } from "@/lib/crm/types";
import { CrmShell } from "../shell";
import { BookingForm } from "./form";

export const metadata: Metadata = { title: "My calendar" };

// The clock, read once per request.
const nowMs = () => Date.now();

// A seller's own booking calendar: one link people open to pick a time with them, inside the
// hours the seller sets. What is already in their calendar is never offered.
export default async function BookingPage() {
  const { viewer, db } = await crmViewer();
  const [saved, origin, { data: booked }] = await Promise.all([
    bookingCalendar(db, { profileId: viewer.id }),
    siteOrigin(),
    db.from("calendar_events").select("id, title, starts_at, lead_id").eq("owner_id", viewer.id).not("lead_id", "is", null).gte("ends_at", new Date(nowMs()).toISOString()).order("starts_at").limit(12),
  ]);
  const calendar: BookingCalendar = saved ?? { slug: slugOf(displayName(viewer)) || "call", title: "Discovery call", minutes: 30, hours: { mon: [540, 1020], tue: [540, 1020], wed: [540, 1020], thu: [540, 1020], fri: [540, 1020] }, timezone: "", noticeHours: 4, daysAhead: 21, active: false };
  return (
    <WindowPage>
      <CrmShell active="booking">
        <div className="grid gap-5 @min-[62rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader title="Your booking link" description="Share it: people pick a free time, and the call lands in your calendar." />
            <div className="p-5">
              <BookingForm calendar={calendar} origin={origin} isNew={!saved} />
            </div>
          </Card>
          <Card className="self-start">
            <CardHeader title="Booked with you" />
            {(booked ?? []).length ? (
              <ul className="divide-y divide-white/[0.06]">
                {(booked ?? []).map((b) => (
                  <li key={b.id}>
                    <Link href={`/crm/contacts/${b.lead_id}`} className="flex items-center gap-3 px-5 py-3 text-[13.5px] hover:bg-white/[0.03]">
                      <span className="min-w-0 flex-1 truncate text-ink">{b.title}</span>
                      <span className="shrink-0 text-[12.5px] text-muted">
                        <LocalDate value={b.starts_at} preset="short" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-[13px] text-muted">Nothing booked yet.</p>
            )}
            <p className="border-t border-white/[0.06] px-5 py-3 text-[13px]">
              <Link href="/calendar" className="inline-flex items-center gap-1.5 font-medium text-accent">
                Open your full calendar <ArrowRight size={14} aria-hidden />
              </Link>
            </p>
          </Card>
        </div>
      </CrmShell>
    </WindowPage>
  );
}
