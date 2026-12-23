import "server-only";
import type { Viewer } from "@/lib/auth";
import { onboardingFacts } from "@/lib/home";
import { clientFaces } from "@/lib/home-social";
import { getBrand } from "@/lib/brand-server";
import { createClient } from "@/lib/supabase/server";
import { stepByKey, stepsDone, STEPS } from "@/lib/onboarding";
import { phaseOf, type Who } from "@/lib/pipeline";
import { byUrgency, pipelineCards } from "@/lib/pipeline-cards";
import type { L } from "@/lib/i18n";

// Each client on one line, from their welcome to their delivered videos: where everything
// stands, what comes next and who it is waiting on. For the studio's desktop.

export type PipelineVideo = { id: string; title: string; phase: string; next: L; who: Who; due: string | null; overdue: boolean; soon: boolean };
export type ClientPipeline = {
  id: string;
  name: string;
  face: string | null;
  // The welcome steps done, out of how many. Null: this client was added without one.
  welcome: { done: number; of: number; finished: boolean } | null;
  counts: Record<string, number>;
  next: { label: L; who: Who; href: string } | null;
  due: string | null;
  overdue: boolean;
  soon: boolean;
  videos: PipelineVideo[];
};

export async function clientPipelines(viewer: Viewer): Promise<ClientPipeline[]> {
  const { crew } = await getBrand();
  const supabase = await createClient();
  const [{ data: clients }, cards, welcomes, faces] = await Promise.all([
    supabase.from("clients").select("id, name, created_at").order("created_at", { ascending: false }).limit(300),
    pipelineCards(crew, 30),
    onboardingFacts(),
    clientFaces(viewer.agencyId),
  ]);
  const rows = (clients ?? []).map((c): { rank: number; row: ClientPipeline } => {
    const mine = cards.filter((v) => v.client?.id === c.id).sort(byUrgency);
    const open = mine.filter((v) => v.status !== "delivered");
    const welcome = welcomes.find((w) => w.client.id === c.id);
    const counts: Record<string, number> = {};
    for (const v of mine) counts[phaseOf(v.status).key] = (counts[phaseOf(v.status).key] ?? 0) + 1;
    // The most pressing video the studio can move, else the most pressing one.
    const lead = open.find((v) => v.overdue) ?? open.find((v) => v.next.who === "studio") ?? open[0];
    const waiting = welcome && welcome.step !== "done" ? welcome : null;
    const next = lead
      ? { label: lead.next.label, who: lead.next.who, href: `/videos/${lead.id}` }
      : waiting && waiting.step !== "done"
        ? { label: stepByKey(waiting.step).label, who: waiting.waiting === "client" ? ("client" as const) : ("studio" as const), href: `/onboarding/${c.id}` }
        : null;
    const dated = open.find((v) => v.due);
    // Late first, then what the studio can move, then what waits on someone else, then the rest.
    const rank = open.some((v) => v.overdue) ? 0 : next?.who === "studio" && lead ? 1 : lead ? 2 : next ? 3 : mine.length ? 4 : 5;
    const row: ClientPipeline = {
      id: c.id,
      name: c.name,
      face: faces.get(c.id) ?? null,
      welcome: welcome ? { done: waiting ? STEPS.filter((s) => stepsDone(welcome.facts)[s.key]).length : STEPS.length, of: STEPS.length, finished: !waiting } : null,
      counts,
      next,
      due: dated?.due ?? null,
      overdue: open.some((v) => v.overdue),
      soon: !!dated?.soon,
      videos: mine.map((v) => ({ id: v.id, title: v.title, phase: phaseOf(v.status).key, next: v.next.label, who: v.next.who, due: v.due, overdue: v.overdue, soon: v.soon })),
    };
    return { rank, row };
  });
  return rows.sort((a, b) => a.rank - b.rank || (a.row.due ?? "9999").localeCompare(b.row.due ?? "9999")).map((r) => r.row);
}
