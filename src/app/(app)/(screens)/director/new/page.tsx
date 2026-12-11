import type { Metadata } from "next";
import Link from "next/link";
import { requireApp } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { filmViewer } from "@/lib/director/access";
import { STORIES } from "@/lib/director/scenes";
import { PLACES } from "@/lib/director/types";
import { NewFilm } from "./form";

export const metadata: Metadata = { title: "New film" };

// A new film: the story it tells and where it can be shot. The team also says whose it is.
export default async function NewFilmPage() {
  await requireApp("director");
  const viewer = await filmViewer();
  const db = await agencyDb();
  const staff = viewer.role !== "client";
  const [{ data: clients }, { data: videos }] = await Promise.all([
    staff ? db.from("clients").select("id, name").order("name").limit(300) : Promise.resolve({ data: [] }),
    (viewer.role === "client" ? db.from("videos").select("id, title, client_id").eq("client_id", viewer.clientId ?? "00000000-0000-0000-0000-000000000000") : db.from("videos").select("id, title, client_id")).order("created_at", { ascending: false }).limit(200),
  ]);
  return (
    <WindowPage>
      <PageHeader eyebrow={<Link href="/director">Director</Link>} title="New film" description="Two choices, then your shot list is ready." />
      <NewFilm stories={STORIES.map((s) => ({ id: s.id, name: s.name, line: s.line, beats: s.beats.map((b) => b.name) }))} places={[...PLACES]} clients={staff ? (clients ?? []) : null} videos={(videos ?? []).map((v) => ({ id: v.id, title: v.title, clientId: v.client_id }))} />
    </WindowPage>
  );
}
