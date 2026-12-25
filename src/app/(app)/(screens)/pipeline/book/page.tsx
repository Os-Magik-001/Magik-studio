import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { Card, CardHeader, PageHeader, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";
import { bookingOpen, canCancel, shootSlots } from "@/lib/shoots/booking";
import { clientBooking, crewBusy } from "@/lib/shoots/booking-data";
import { ShootPicker } from "./picker";
import { CancelShoot } from "./cancel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Book a shoot", "Réserver un tournage") };
}

const DAY = 86_400_000;
// The clock, read once per request.
const nowMs = () => Date.now();

// The client books their shoot: a free time with their videographer, for the videos waiting to
// be filmed. The videographer gets a notification right away. Their shoots to come are listed
// beside it, and the ones they booked can be called off until the videographer's notice.
export default async function BookShootPage({ searchParams }: { searchParams: Promise<{ with?: string; booked?: string; cancelled?: string }> }) {
  const viewer = await requireRole("client");
  const [brand, t, params] = await Promise.all([getBrand(), getT(), searchParams]);
  if (!viewer.clientId || !bookingOpen(brand)) notFound();
  const db = await agencyDb();
  const now = nowMs();
  const booking = await clientBooking(db, viewer.clientId, now);
  const member = booking.crew.find((c) => c.id === params.with) ?? booking.crew[0] ?? null;
  const slots = member ? shootSlots(member.calendar, await crewBusy(db, member.id, now, now + (member.calendar.daysAhead + 2) * DAY), now) : [];
  const bookedAt = Number(params.booked);
  const justBooked = Number.isFinite(bookedAt) ? booking.upcoming.find((u) => u.booked && Date.parse(u.start) === bookedAt) : undefined;
  const address = booking.upcoming.find((u) => u.booked && u.location)?.location ?? booking.address ?? "";

  return (
    <WindowPage>
      <PageHeader
        eyebrow={
          <Link href="/pipeline" className="hover:text-ink">
            {t("Pipeline", "Production")}
          </Link>
        }
        title={t("Book a shoot", "Réserver un tournage")}
        description={t("Pick a free time with your videographer. They get a notification right away.", "Choisissez une heure libre avec votre vidéaste. Il reçoit une notification tout de suite.")}
      />
      {justBooked && (
        <section role="status" className="mb-5 flex items-start gap-3 rounded-[18px] border border-success/35 bg-success-soft p-4">
          <CalendarCheck size={22} className="mt-0.5 shrink-0 text-success" aria-hidden />
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">{t("You're booked.", "C'est réservé.")}</h2>
            <p className="mt-0.5 text-[13.5px] text-ink-2">
              <LocalDate value={justBooked.start} preset="full" />
              {justBooked.videographer && <> · {t(`${justBooked.videographer} has been told.`, `${justBooked.videographer} a été averti.`)}</>}
            </p>
            <p className="mt-1 text-[13px] text-muted">
              {t("It's in your ", "Il est aussi dans votre ")}
              <Link href="/calendar" className="font-medium text-accent">
                {t("Calendar", "Calendrier")}
              </Link>
              .
            </p>
          </div>
        </section>
      )}
      {params.cancelled === "1" && !justBooked && (
        <section role="status" className="frost mb-5 rounded-[18px] p-4 text-[13.5px] text-ink-2">
          {t("The shoot is cancelled and your videographer has been told. You can book another time.", "Le tournage est annulé et votre vidéaste a été averti. Vous pouvez réserver une autre heure.")}
        </section>
      )}
      <div className="grid gap-5 @min-[62rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t("Pick a time", "Choisir une heure")} />
          <div className="p-5">
            {booking.waiting === 0 ? (
              <p className="text-[14px] text-ink-2">
                {booking.toApprove
                  ? t("Approve your scripts first: you can book as soon as one is approved.", "Approuvez d'abord vos scripts : vous pourrez réserver dès que l'un d'eux sera approuvé.")
                  : booking.upcoming.length
                    ? t("All your videos have their shoot. You can book again when new videos are ready.", "Toutes vos vidéos ont leur tournage. Vous pourrez réserver à nouveau quand de nouvelles vidéos seront prêtes.")
                    : t("No video is waiting to be filmed right now.", "Aucune vidéo n'attend d'être filmée pour l'instant.")}
              </p>
            ) : !member ? (
              <p className="text-[14px] text-ink-2">{t("The studio is planning your shoot and will give you a date.", "Le studio planifie votre tournage et vous donnera une date.")}</p>
            ) : (
              <>
                {booking.crew.length > 1 && (
                  <nav aria-label={t("Videographer", "Vidéaste")} className="mb-4 flex flex-wrap gap-2">
                    {booking.crew.map((c) => (
                      <Link
                        key={c.id}
                        href={`/pipeline/book?with=${c.id}`}
                        aria-current={c.id === member.id ? "true" : undefined}
                        className={cx("rounded-full px-3.5 py-1.5 text-[13px] font-medium", c.id === member.id ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]")}
                      >
                        {c.name}
                      </Link>
                    ))}
                  </nav>
                )}
                <ShootPicker key={member.id} crew={{ id: member.id, name: member.name }} minutes={member.calendar.minutes} slots={slots} videos={member.videos.map((v) => ({ id: v.id, title: v.title }))} address={address} />
              </>
            )}
          </div>
        </Card>
        <Card className="self-start">
          <CardHeader title={t("Your shoots to come", "Vos tournages à venir")} />
          {booking.upcoming.length ? (
            <ul className="divide-y divide-white/[0.06]">
              {booking.upcoming.map((u) => {
                const cancellable = u.booked && canCancel(Date.parse(u.start), u.noticeHours, now);
                return (
                  <li key={u.id} className="flex flex-wrap items-start gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13.5px] font-medium text-ink">
                        <LocalDate value={u.start} preset="full" />
                      </div>
                      <div className="mt-0.5 text-[12.5px] text-ink-2">{u.titles.join(" · ")}</div>
                      {u.location && <div className="text-[12.5px] text-muted">{u.location}</div>}
                      {u.videographer && <div className="text-[12.5px] text-muted">{t(`With ${u.videographer}`, `Avec ${u.videographer}`)}</div>}
                      {u.booked && !cancellable && <div className="mt-1 text-[12px] text-muted">{t("To change it now, contact the studio.", "Pour le changer maintenant, contactez le studio.")}</div>}
                    </div>
                    {cancellable && <CancelShoot shootId={u.id} crew={u.videographer} />}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="p-5 text-[13px] text-muted">{t("No shoot planned yet.", "Aucun tournage prévu pour l'instant.")}</p>
          )}
        </Card>
      </div>
    </WindowPage>
  );
}
