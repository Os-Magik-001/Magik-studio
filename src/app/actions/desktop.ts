"use server";

import { getViewer } from "@/lib/auth";
import { notificationHref } from "@/lib/notification-links";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";
import { getBrand } from "@/lib/brand-server";
import { fullName } from "@/lib/crm/types";
import { getLang, getT } from "@/lib/i18n-server";

export type SpotlightHit = { kind: "client" | "contact" | "video" | "event"; id: string; title: string; subtitle: string; href: string };

// Spotlight's search over what the viewer may see (RLS decides): clients, the CRM's contacts,
// videos, events.
export async function searchDesktop(query: string): Promise<SpotlightHit[]> {
  const viewer = await getViewer();
  const t = await getT();
  const q = String(query ?? "").trim().slice(0, 60);
  if (q.length < 2) return [];
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const supabase = await createClient();
  const role = viewer.role;
  const hits: SpotlightHit[] = [];

  if (role === "admin" || role === "editor" || role === "seller" || role === "support") {
    const { data } = await supabase.from("clients").select("id, name").ilike("name", like).order("name").limit(6);
    for (const c of data ?? []) {
      hits.push({
        kind: "client",
        id: c.id,
        title: c.name,
        subtitle: role === "seller" ? t("Client onboarding", "Accueil client") : role === "support" ? t("Client service", "Service client") : t("Client folder", "Dossier client"),
        href: role === "seller" ? `/onboarding/${c.id}` : role === "support" ? `/service?client=${c.id}` : `/clients/${c.id}`,
      });
    }
  }
  if ((role === "admin" || role === "seller") && !(await getBrand()).hiddenApps.includes("crm")) {
    // Every word has to be somewhere in their name, their business or their email; a number is
    // found however it was typed.
    let contacts = supabase.from("leads").select("id, first_name, last_name, business").order("created_at", { ascending: false }).limit(6);
    const digits = q.replace(/\D/g, "");
    if (digits.length >= 4 && /^[\d\s()+.-]+$/.test(q)) contacts = contacts.ilike("phone", `%${digits.split("").join("%")}%`);
    else {
      // Commas, brackets and quotes would end the list of columns: they match anything.
      for (const word of q.split(/\s+/).slice(0, 4)) {
        const inside = `"%${word.replace(/[(),"\\%_]/g, (c) => (c === "%" || c === "_" ? `\\\\${c}` : "_"))}%"`;
        contacts = contacts.or(["first_name", "last_name", "business", "email"].map((column) => `${column}.ilike.${inside}`).join(","));
      }
    }
    const { data } = await contacts;
    for (const c of data ?? []) {
      const name = fullName(c);
      hits.push({ kind: "contact", id: c.id, title: name || c.business, subtitle: c.business && c.business !== name ? `${t("Contact", "Contact")} · ${c.business}` : t("Contact", "Contact"), href: `/crm/contacts/${c.id}` });
    }
  }
  if (role !== "seller") {
    // The client service reads the videos through its studio.
    const { data } = await (role === "support" ? (await agencyDb()).from("videos").select("id, title, clients(name)").eq("internal", false).not("client_id", "is", null).ilike("title", like).order("updated_at", { ascending: false }).limit(8) : supabase
      .from("videos")
      .select("id, title, clients(name)")
      .ilike("title", like)
      .order("updated_at", { ascending: false })
      .limit(8));
    for (const v of data ?? []) {
      hits.push({
        kind: "video",
        id: v.id,
        title: v.title,
        subtitle: v.clients?.name ?? t("Video", "Vidéo"),
        href: role === "client" ? `/review/${v.id}` : role === "support" ? `/service/videos/${v.id}` : role === "videographer" ? `/shoots/${v.id}` : `/videos/${v.id}`,
      });
    }
  }
  const { data: events } = await supabase
    .from("calendar_events")
    .select("id, title, starts_at")
    .ilike("title", like)
    .order("starts_at", { ascending: false })
    .limit(5);
  for (const e of events ?? []) {
    hits.push({ kind: "event", id: e.id, title: e.title, subtitle: t("Calendar", "Calendrier"), href: `/calendar?date=${e.starts_at.slice(0, 10)}&event=${e.id}` });
  }
  return hits;
}

// The menu bar's and the Dock's unread badge.
export async function unreadCount(): Promise<number> {
  await getViewer();
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}

export type FeedItem = { id: string; title: string; body: string | null; kind: string; at: string; unread: boolean; href: string | null };

// The notification center: the latest notifications, where each one leads.
export async function notificationFeed(): Promise<{ items: FeedItem[]; unread: number }> {
  const [viewer, lang] = await Promise.all([getViewer(), getLang()]);
  const supabase = await createClient();
  const [{ data }, { count }] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, title, body, kind, read_at, created_at, video_id, client_id")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  return {
    unread: count ?? 0,
    items: (data ?? []).map((n) => ({
      id: n.id,
      title: n.title,
      body: friendlyError(n.body, lang),
      kind: n.kind,
      at: n.created_at,
      unread: !n.read_at,
      href: notificationHref(viewer.role, n),
    })),
  };
}

// Marks one notification (or all of them) read; RLS keeps it to the viewer's own.
export async function markRead(id?: string): Promise<number> {
  const viewer = await getViewer();
  const supabase = await createClient();
  let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", viewer.id).is("read_at", null);
  if (id) q = q.eq("id", id);
  await q;
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return count ?? 0;
}
