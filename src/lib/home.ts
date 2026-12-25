import "server-only";
import type { Viewer } from "@/lib/auth";
import type { Db } from "@/lib/supabase/admin";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { clientPay, type CardView } from "@/lib/pay/cards";
import { notificationHref } from "@/lib/notification-links";
import { PHASES, phaseOf } from "@/lib/pipeline";
import { billedTo } from "@/lib/invoices";
import { currentStep, stepByKey, stepsDone, waitingOn, STEPS, type OnboardingFacts } from "@/lib/onboarding";
import { videoStatusIndex, videoStatusLabel, VIDEO_STATUSES, type VideoStatus } from "@/lib/workflow";
import { getT } from "@/lib/i18n-server";
import { localeOf } from "@/lib/i18n";

// What Home (the command center) shows, for the viewer's role. Everything the viewer reads
// goes through RLS, except where noted.

export type TodayItem = { at: string; allDay: boolean; title: string; detail: string; href: string; tone: "accent" | "info" | "danger" | "neutral" };
export type Kpi = { icon: "clients" | "delivered" | "team" | "welcome" | "waiting" | "money"; label: string; value: string; href: string };
// The videos in production, by phase.
export type PhaseCount = { key: string; label: string; count: number };
export type Overview = { title: string; label: string; value: string; delta: number | null; chart: { label: string; value: number }[]; kpis: Kpi[]; phases: PhaseCount[] | null; money: boolean };
export type VideoRow = { id: string; title: string; client: string; status: VideoStatus; statusLabel: string; progress: number; due: string | null; href: string };
export type OnboardingRow = { id: string; name: string; contact: string; label: string; waiting: "seller" | "client" | "done"; done: number; href: string };
export type ActivityRow = { id: string; title: string; body: string | null; at: string; href: string | null; unread: boolean };
export type InvoiceRow = { id: string; number: string; client: string; total: number; currency: string; status: string; due: string | null };

export type HomeData = {
  today: TodayItem[];
  overview: Overview | null;
  production: { rows: VideoRow[]; deadlines: VideoRow[] } | null;
  onboarding: { rows: OnboardingRow[]; open: number; waiting: number } | null;
  invoices: { rows: InvoiceRow[]; outstanding: number; currency: string } | null;
  activity: ActivityRow[];
  client: {
    videos: VideoRow[];
    toReview: number;
    logo: string | null;
    colors: string[];
    fonts: string[];
    invoice: InvoiceRow | null;
    contract: { name: string; signed: boolean } | null;
    // Their card on file; undefined when the studio takes no card.
    card: CardView | null | undefined;
  } | null;
};

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString();
// Calendar dates (due dates) are compared in the studio's time zone.
const localDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(d);

function progressOf(status: VideoStatus) {
  return Math.round(((videoStatusIndex(status) + 1) / VIDEO_STATUSES.length) * 100);
}

function weeks(count: number) {
  // Monday-started weeks, oldest first.
  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(monday.getTime() - (count - 1 - i) * 7 * DAY);
    return { start, end: new Date(start.getTime() + 7 * DAY) };
  });
}

const fmtMoney = (cents: number, currency: string, locale = "en-CA") =>
  new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);

export async function homeData(viewer: Viewer): Promise<HomeData> {
  const [supabase, t] = await Promise.all([createClient(), getT()]);
  const locale = localeOf(t.lang);
  const money = (cents: number, currency: string) => fmtMoney(cents, currency, t.lang === "fr" ? "fr-CA" : "en-CA");
  const role = viewer.role;
  const staff = role === "admin" || role === "editor";
  const sales = role === "admin" || role === "seller";
  // Sellers and the client service don't work on videos.
  const films = role !== "seller" && role !== "support";
  const today = localDay(new Date());
  const weekAhead = localDay(new Date(Date.now() + 7 * DAY));

  const [notes, videos, shoots, invoices] = await Promise.all([
    supabase.from("notifications").select("id, title, body, kind, read_at, created_at, video_id, client_id").order("created_at", { ascending: false }).limit(5),
    !films
      ? Promise.resolve({ data: [] as { id: string; title: string; status: VideoStatus; due_on: string | null; updated_at: string; clients: { name: string } | null }[] })
      : supabase.from("videos").select("id, title, status, due_on, updated_at, clients(name)").eq("internal", false).order("updated_at", { ascending: false }).limit(200),
    !films
      ? Promise.resolve({ data: [] as { id: string; video_id: string; starts_at: string; location: string | null; videos: { title: string } | null }[] })
      : supabase.from("shoots").select("id, video_id, starts_at, location, videos(title)").gte("starts_at", iso(new Date(Date.now() - 3 * 3600_000))).order("starts_at").limit(8),
    sales || role === "client"
      ? supabase.from("invoices").select("id, number, status, total_cents, currency, issued_on, due_on, bill_to, clients(name)").neq("status", "void").order("created_at", { ascending: false }).limit(200)
      : Promise.resolve({ data: [] as { id: string; number: string; status: string; total_cents: number; currency: string; issued_on: string; due_on: string | null; bill_to: unknown; clients: { name: string } | null }[] }),
  ]);

  const videoHref = (id: string) => (role === "client" ? `/review/${id}` : role === "videographer" ? `/shoots/${id}` : `/videos/${id}`);
  const rowOf = (v: { id: string; title: string; status: VideoStatus; due_on: string | null; clients: { name: string } | null }): VideoRow => ({
    id: v.id,
    title: v.title,
    client: v.clients?.name ?? "",
    status: v.status,
    statusLabel: videoStatusLabel(v.status, t.lang),
    progress: progressOf(v.status),
    due: v.due_on,
    href: videoHref(v.id),
  });
  const allVideos = videos.data ?? [];
  const open = allVideos.filter((v) => v.status !== "delivered");

  // ------------------------------------------------------------ activity
  const activityHref = (n: { video_id: string | null; client_id: string | null; kind: string }) => notificationHref(role, n) ?? "/notifications";
  const activity = (notes.data ?? []).map((n) => ({ id: n.id, title: n.title, body: n.body, at: n.created_at, href: activityHref(n), unread: !n.read_at }));

  // ------------------------------------------------------------ today
  const items: TodayItem[] = [];
  for (const s of shoots.data ?? []) {
    items.push({
      at: s.starts_at,
      allDay: false,
      title: `${t("Shoot", "Tournage")} · ${s.videos?.title ?? t("Video", "Vidéo")}`,
      detail: s.location ?? t("Location to confirm", "Lieu à confirmer"),
      href: role === "client" ? `/review/${s.video_id}` : `/shoots/${s.video_id}`,
      tone: "accent",
    });
  }
  // The studio's deadlines, as in the Calendar: not for clients.
  for (const v of role === "client" ? [] : open) {
    if (v.due_on && v.due_on >= today && v.due_on <= weekAhead) {
      items.push({ at: `${v.due_on}T23:59:00`, allDay: true, title: `${t("Due", "Échéance")} · ${v.title}`, detail: v.clients?.name ?? videoStatusLabel(v.status, t.lang), href: videoHref(v.id), tone: "info" });
    }
  }
  for (const inv of invoices.data ?? []) {
    if (sales && inv.due_on && (inv.status === "issued" || inv.status === "sent") && inv.due_on <= weekAhead) {
      items.push({
        at: `${inv.due_on}T23:58:00`,
        allDay: true,
        title: t(`Invoice ${inv.number} due`, `Facture ${inv.number} à payer`),
        detail: `${inv.clients?.name ?? billedTo(inv.bill_to)} · ${money(inv.total_cents, inv.currency)}`,
        href: "/onboarding/invoices",
        tone: inv.due_on < today ? "danger" : "neutral",
      });
    }
  }
  // The person's own events and the posting dates of the week (the Calendar's, through RLS).
  const weekEnd = iso(new Date(Date.now() + 7 * DAY));
  const [{ data: events }, { data: posts }] = await Promise.all([
    supabase.from("calendar_events").select("id, title, starts_at, all_day, location").gte("ends_at", iso(new Date(Date.now() - 3600_000))).lt("starts_at", weekEnd).order("starts_at").limit(8),
    !films
      ? Promise.resolve({ data: [] as { id: string; title: string; post_at: string | null; clients: { name: string } | null }[] })
      : supabase.from("videos").select("id, title, post_at, clients(name)").gte("post_at", iso(new Date(Date.now() - 3600_000))).lt("post_at", weekEnd).order("post_at").limit(6),
  ]);
  for (const e of events ?? []) {
    items.push({ at: e.starts_at, allDay: e.all_day, title: e.title, detail: e.location ?? t("Calendar", "Calendrier"), href: `/calendar?date=${e.starts_at.slice(0, 10)}&event=${e.id}`, tone: "neutral" });
  }
  for (const v of posts ?? []) {
    if (v.post_at) items.push({ at: v.post_at, allDay: false, title: `${t("Posting", "Publication")} · ${v.title}`, detail: v.clients?.name ?? "", href: videoHref(v.id), tone: "accent" });
  }
  items.sort((a, b) => a.at.localeCompare(b.at));

  // ------------------------------------------------------------ money (sales)
  const allInvoices = invoices.data ?? [];
  const currency = allInvoices[0]?.currency ?? "CAD";
  const monthStart = today.slice(0, 8) + "01";
  const lastMonthStart = localDay(new Date(new Date(monthStart + "T12:00:00").getTime() - 20 * DAY)).slice(0, 8) + "01";
  const sum = (rows: typeof allInvoices) => rows.reduce((s, i) => s + i.total_cents, 0);
  const thisMonth = sum(allInvoices.filter((i) => i.issued_on >= monthStart));
  // Against the same days of the month before: a month under way isn't compared with a whole one.
  const lastMonth = sum(allInvoices.filter((i) => i.issued_on >= lastMonthStart && i.issued_on < monthStart && i.issued_on.slice(8) <= today.slice(8)));
  const weekly = weeks(8).map((w) => ({
    label: w.start.toLocaleDateString(locale, { month: "short", day: "numeric" }),
    value: sum(allInvoices.filter((i) => i.issued_on >= localDay(w.start) && i.issued_on < localDay(w.end))) / 100,
  }));

  const phaseCounts = PHASES.filter((p) => p.key !== "done").map((p) => ({ key: p.key, label: t(p.label), count: open.filter((v) => phaseOf(v.status).key === p.key).length }));

  // ------------------------------------------------------------ per role
  let overview: Overview | null = null;
  let production: HomeData["production"] = null;
  let onboarding: HomeData["onboarding"] = null;
  let invoicePanel: HomeData["invoices"] = null;
  let client: HomeData["client"] = null;

  if (staff || role === "videographer") {
    const byDue = [...open].sort((a, b) => (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"));
    production = {
      rows: open.slice(0, 5).map(rowOf),
      deadlines: byDue.filter((v) => v.due_on).slice(0, 4).map(rowOf),
    };
  }

  if (sales || role === "support") {
    // The client service welcomes the clients too, and reads through its studio.
    const facts = await onboardingFacts(role === "support" ? await agencyDb() : undefined);
    const inProgress = facts.filter((f) => f.step !== "done").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    onboarding = {
      rows: inProgress.slice(0, 4).map((f) => ({
        id: f.client.id,
        name: f.client.name,
        contact: f.client.contact_name ?? f.client.email ?? "",
        label: f.step === "done" ? t("Finished", "Terminé") : t(stepByKey(f.step).label),
        waiting: f.waiting,
        done: STEPS.filter((s) => stepsDone(f.facts)[s.key]).length,
        href: `/onboarding/${f.client.id}`,
      })),
      open: inProgress.length,
      waiting: inProgress.filter((f) => f.waiting === "client").length,
    };
    const outstanding = allInvoices.filter((i) => i.status === "issued" || i.status === "sent");
    invoicePanel = {
      rows: outstanding.slice(0, 5).map((i) => ({ id: i.id, number: i.number, client: i.clients?.name ?? "", total: i.total_cents, currency: i.currency, status: i.status, due: i.due_on })),
      outstanding: sum(outstanding),
      currency,
    };
  }

  if (role === "admin" || role === "seller") {
    const delta = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : null;
    const [{ count: clients }, { count: team }] = await Promise.all([
      supabase.from("clients").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }).neq("role", "client"),
    ]);
    const delivered30 = allVideos.filter((v) => v.status === "delivered" && Date.now() - new Date(v.updated_at).getTime() < 30 * DAY).length;
    overview = {
      title: t("Studio overview", "Aperçu du studio"),
      label: t("Invoiced this month", "Facturé ce mois-ci"),
      value: money(thisMonth, currency),
      delta,
      chart: weekly,
      money: true,
      phases: role === "admin" ? phaseCounts : null,
      kpis:
        role === "admin"
          ? [
              { icon: "clients", label: t("Clients", "Clients"), value: String(clients ?? 0), href: "/clients" },
              { icon: "delivered", label: t("Delivered · 30 days", "Livrées · 30 jours"), value: String(delivered30), href: "/pipeline" },
              { icon: "team", label: t("Team", "Équipe"), value: String(team ?? 0), href: "/team" },
            ]
          : [
              { icon: "welcome", label: t("Onboarding", "Accueil client"), value: String(onboarding?.open ?? 0), href: "/onboarding" },
              { icon: "waiting", label: t("Waiting on clients", "En attente des clients"), value: String(onboarding?.waiting ?? 0), href: "/onboarding" },
              { icon: "money", label: t("Outstanding", "À recevoir"), value: money(invoicePanel?.outstanding ?? 0, currency), href: "/onboarding/invoices" },
              { icon: "clients", label: t("Clients", "Clients"), value: String(clients ?? 0), href: "/onboarding?show=done" },
            ],
    };
  } else if (role === "editor") {
    const deliveries = weeks(8).map((w) => ({
      label: w.start.toLocaleDateString(locale, { month: "short", day: "numeric" }),
      value: allVideos.filter((v) => v.status === "delivered" && v.updated_at >= iso(w.start) && v.updated_at < iso(w.end)).length,
    }));
    overview = {
      title: t("Studio overview", "Aperçu du studio"),
      label: t("Delivered in 8 weeks", "Livrées en 8 semaines"),
      value: String(deliveries.reduce((n, w) => n + w.value, 0)),
      delta: null,
      chart: deliveries,
      money: false,
      phases: phaseCounts,
      kpis: [],
    };
  }

  if (role === "client" && viewer.clientId) {
    const [{ data: kit }, { data: contracts }] = await Promise.all([
      supabase.from("brand_kits").select("logo_path, colors, fonts").eq("client_id", viewer.clientId).maybeSingle(),
      supabase.from("contracts").select("file_name, status").order("created_at", { ascending: false }).limit(1),
    ]);
    const logo = kit?.logo_path ? ((await signedUrls("brand", [kit.logo_path])).get(kit.logo_path) ?? null) : null;
    const inv = allInvoices[0];
    const mine = [...allVideos].sort((a, b) => Number(b.status === "client_review") - Number(a.status === "client_review"));
    client = {
      videos: mine.slice(0, 5).map(rowOf),
      toReview: allVideos.filter((v) => v.status === "client_review").length,
      logo,
      colors: kit?.colors ?? [],
      fonts: kit?.fonts ?? [],
      invoice: inv ? { id: inv.id, number: inv.number, client: "", total: inv.total_cents, currency: inv.currency, status: inv.status, due: inv.due_on } : null,
      contract: contracts?.[0] ? { name: contracts[0].file_name, signed: contracts[0].status === "signed" } : null,
      card: viewer.clientId ? (await clientPay(viewer.agencyId, viewer.clientId))?.card : undefined,
    };
  }

  return { today: items.slice(0, 6), overview, production, onboarding, invoices: invoicePanel, activity, client };
}

// Every onboarding the viewer can see, with where it stands. Used by Home, the Onboarding app and
// the client service, which reads it with the studio's own client (`db`).
export async function onboardingFacts(db?: Db) {
  const supabase = db ?? (await createClient());
  const [{ data: rows }, { data: invoices }, { data: contracts }, { data: invites }, { data: accounts }] = await Promise.all([
    supabase.from("onboardings").select("client_id, questions_done_at, references_done_at, brand_done_at, completed_at, invoice_skipped_at, contract_skipped_at, created_at, clients(id, name, contact_name, email, pack_id, seller_id)"),
    supabase.from("invoices").select("client_id, status, created_at").order("created_at", { ascending: false }),
    supabase.from("contracts").select("client_id, status, created_at").order("created_at", { ascending: false }),
    supabase.from("client_invites").select("client_id, sent_at, opened_at, used_at, expires_at, revoked_at, created_at").order("created_at", { ascending: false }),
    supabase.from("profiles").select("client_id").eq("role", "client"),
  ]);
  const first = <T extends { client_id: string }>(list: T[] | null, id: string) => list?.find((x) => x.client_id === id) ?? null;
  return (rows ?? [])
    .filter((r) => r.clients)
    .map((r) => {
      const c = r.clients!;
      const facts: OnboardingFacts = {
        hasInfos: !!(c.contact_name && c.email),
        packId: c.pack_id,
        invoice: first(invoices?.filter((i) => i.status !== "void") ?? null, c.id),
        contract: first(contracts, c.id),
        invite: first(invites, c.id),
        hasAccount: !!accounts?.some((a) => a.client_id === c.id),
        progress: r,
      };
      return { client: c, createdAt: r.created_at, facts, step: currentStep(facts), waiting: waitingOn(facts) };
    });
}
