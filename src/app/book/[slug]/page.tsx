import type { Metadata } from "next";
import { displayName } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { SetupFrame } from "@/components/setup/setup-frame";
import { bookingCalendar, busyFor, slugOf } from "@/lib/crm/data";
import { freeSlots } from "@/lib/crm/slots";
import { Picker } from "./picker";
import { getT } from "@/lib/i18n-server";

export const instant = false;

// The clock, read once per request.
const nowMs = () => Date.now();

async function load(slug: string) {
  const db = await agencyDb();
  const calendar = await bookingCalendar(db, { slug: slugOf(slug) });
  if (!calendar?.active) return null;
  const { data: seller } = await db.from("profiles").select("full_name, email, paused_at").eq("id", calendar.profileId).maybeSingle();
  if (!seller || seller.paused_at) return null;
  return { db, calendar, seller: displayName(seller).split(/\s+/)[0] };
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const [found, brand] = await Promise.all([load((await params).slug), getBrand()]);
  return { title: { absolute: found ? `${found.calendar.title} · ${brand.studio}` : brand.studio }, robots: { index: false, follow: false } };
}

// A seller's booking link, open to anyone who has it: pick a free time, leave a name and a
// number, and the call is in the seller's calendar. Only free times are shown: the seller's
// hours, minus what their calendar already holds.
export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const [found, brand, t] = await Promise.all([load((await params).slug), getBrand(), getT()]);
  if (!found) {
    return (
      <SetupFrame>
        <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
          <h1 className="font-display text-[26px] font-semibold text-ink">{t("This booking link is closed", "Ce lien de réservation est fermé")}</h1>
          <p className="mt-2 text-[14.5px] text-muted">{t(`Ask ${brand.studio} for a new one.`, `Demandez-en un nouveau à ${brand.studio}.`)}</p>
        </div>
      </SetupFrame>
    );
  }
  const { db, calendar, seller } = found;
  const now = nowMs();
  const busy = await busyFor(db, calendar.profileId, now, now + (calendar.daysAhead + 2) * 86_400_000);
  const slots = freeSlots({ hours: calendar.hours, timezone: calendar.timezone, minutes: calendar.minutes, noticeHours: calendar.noticeHours, daysAhead: calendar.daysAhead, busy, now }).flatMap((d) => d.slots);
  return (
    <SetupFrame>
      <Picker slug={calendar.slug} title={calendar.title} minutes={calendar.minutes} seller={seller} studio={brand.studio} slots={slots} />
    </SetupFrame>
  );
}
