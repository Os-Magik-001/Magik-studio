import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireApp } from "@/lib/brand-server";
import { agencyDb } from "@/lib/supabase/agency";
import { Badge, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { filmViewer } from "@/lib/director/access";
import type { Plan } from "@/lib/director/types";

export const metadata: Metadata = { title: "Director" };

// The Filming Director: the films being shot and the ones done. A film is nine short shots;
// the director gives them one at a time, checks every take, and sorts the clips for the edit.
export default async function DirectorPage() {
  await requireApp("director");
  const viewer = await filmViewer();
  const db = await agencyDb();
  let query = db.from("film_sessions").select("id, title, status, plan, created_at, client_id, clients(name), film_takes(shot_id, good)").order("created_at", { ascending: false }).limit(60);
  if (viewer.role === "client") query = query.eq("client_id", viewer.clientId ?? "00000000-0000-0000-0000-000000000000");
  const { data: sessions } = await query;

  return (
    <WindowPage>
      <PageHeader
        title="Director"
        description="It tells you what to film, checks every take, and sorts your clips for the edit."
        actions={
          <LinkButton href="/director/new" variant="primary">
            <Plus size={16} aria-hidden /> New film
          </LinkButton>
        }
      />
      {!sessions?.length ? (
        <>
          <EmptyState title="No film yet">Start one: you only need your phone.</EmptyState>
          <ol className="mx-auto mt-6 grid max-w-[760px] gap-3 @min-[44rem]:grid-cols-3">
            {[
              ["1", "Pick a story and your places", "Nine shots are planned for you."],
              ["2", "Film one shot at a time", "Each take is checked: framing, light, steadiness."],
              ["3", "Your clips are sorted", "By beat and by place, named for the edit."],
            ].map(([n, title, text]) => (
              <li key={n} className="frost rounded-[18px] p-4">
                <span className="text-[13px] font-semibold text-accent">{n}</span>
                <p className="mt-1 text-[14.5px] font-semibold text-ink">{title}</p>
                <p className="mt-0.5 text-[13px] text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {sessions.map((s) => {
            const plan = s.plan as unknown as Plan;
            const total = plan.shots?.length ?? 9;
            const kept = new Set((s.film_takes ?? []).filter((t) => t.good).map((t) => t.shot_id)).size;
            return (
              <li key={s.id}>
                <Link href={`/director/${s.id}`} className="frost flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-4 py-3.5">
                  <div className="min-w-0 flex-1 basis-[220px]">
                    <p className="truncate text-[14.5px] font-semibold text-ink">{s.title}</p>
                    <p className="truncate text-[12.5px] text-muted">{[viewer.role !== "client" ? (s.clients?.name ?? "The studio") : null, plan.story?.name, plan.places?.join(", ")].filter(Boolean).join(" · ")}</p>
                  </div>
                  <span className="flex w-[120px] items-center gap-2">
                    <span className="h-[5px] flex-1 rounded-full bg-white/[0.08]">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${(Math.min(kept, total) / total) * 100}%` }} />
                    </span>
                    <span className="text-[12px] text-muted tabular-nums">
                      {Math.min(kept, total)}/{total}
                    </span>
                  </span>
                  <Badge tone={s.status === "done" ? "success" : "accent"}>{s.status === "done" ? "Footage ready" : "Filming"}</Badge>
                  <span className="w-[92px] text-right text-[12.5px] text-muted">
                    <LocalDate value={s.created_at} preset="short" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </WindowPage>
  );
}
