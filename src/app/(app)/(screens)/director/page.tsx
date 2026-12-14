import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, Clapperboard, GraduationCap, Plus } from "lucide-react";
import { requireApp } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { agencyDb } from "@/lib/supabase/agency";
import { createClient } from "@/lib/supabase/server";
import { Badge, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { FilmItButton } from "@/components/director/film-button";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { filmViewer, planOf } from "@/lib/director/access";
import { localStory, placeName } from "@/lib/director/scenes";
import { SKILL_LIST } from "@/lib/director/skills";
import type { Plan } from "@/lib/director/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Director", "Réalisateur") };
}

const NONE = "00000000-0000-0000-0000-000000000000";
// A shoot counts as coming up until half a day after it started.
const recent = () => Date.now() - 12 * 3600_000;

// The Filming Director: the videos to shoot, each filmed from its script in one tap, then the
// films being shot and the ones done. The director gives the shots one at a time, checks every
// take, and sorts the clips for the edit. A videographer sees the videos they shoot.
export default async function DirectorPage() {
  await requireApp("director");
  const t = await getT();
  const viewer = await filmViewer();
  const db = await agencyDb();
  const staff = viewer.role !== "client";
  // The videos this person may see (the database's rules for their role), still to be filmed.
  const { data: videos } = staff
    ? await (await createClient())
        .from("videos")
        .select("id, title, status, clients(name), scripts(beats, shot_list, shoot_plan, status), shoots(starts_at)")
        .in("status", ["script", "shoot", "footage_in"])
        .order("created_at", { ascending: false })
        .limit(60)
    : { data: [] };
  const mine = (videos ?? []).map((v) => v.id);

  let query = db.from("film_sessions").select("id, title, status, plan, created_at, client_id, video_id, clients(name), film_takes(shot_id, good)").order("created_at", { ascending: false }).limit(60);
  if (viewer.role === "client") query = query.eq("client_id", viewer.clientId ?? NONE);
  // A videographer or an editor: their own films, and those of the videos they work on.
  if (viewer.role === "videographer" || viewer.role === "editor") query = query.or(`created_by.eq.${viewer.id},video_id.in.(${(mine.length ? mine : [NONE]).join(",")})`);
  const { data: sessions } = await query;

  const filming = new Map((sessions ?? []).filter((s) => s.status === "filming" && s.video_id).map((s) => [s.video_id!, s.id]));
  const now = recent();
  const toShoot = (videos ?? [])
    .map((v) => {
      const shots = v.scripts ? (planOf(v.title, v.scripts)?.shots.length ?? 0) : 0;
      const next = (v.shoots ?? []).map((s) => Date.parse(s.starts_at)).filter((t) => t > now).sort((a, b) => a - b)[0] ?? null;
      return { id: v.id, title: v.title, client: v.clients?.name ?? null, shots, approved: v.scripts?.status === "approved", next, film: filming.get(v.id) ?? null };
    })
    // Videos with a script to film from: those with a shoot coming first, then the approved ones.
    .filter((v) => v.shots > 0 && (v.next !== null || v.approved || v.film))
    .sort((a, b) => (a.next ?? Infinity) - (b.next ?? Infinity) || Number(b.approved) - Number(a.approved))
    .slice(0, 12);

  return (
    <WindowPage>
      <PageHeader
        title={t("Director", "Réalisateur")}
        description={t("It tells you what to film, checks every take, and sorts your clips.", "Il vous dit quoi filmer, vérifie chaque prise et classe vos clips.")}
        actions={
          <LinkButton href="/director/new" variant="primary">
            <Plus size={16} aria-hidden /> {t("New film", "Nouveau tournage")}
          </LinkButton>
        }
      />
      {toShoot.length > 0 && (
        <section className="mb-7">
          <h2 className="kicker mb-2.5">{t("To shoot", "À tourner")}</h2>
          <ul className="flex flex-col gap-2.5">
            {toShoot.map((v) => (
              <li key={v.id} className="frost flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[18px] px-4 py-3.5">
                <Clapperboard size={18} className="shrink-0 text-accent" aria-hidden />
                <div className="min-w-0 flex-1 basis-[220px]">
                  <p className="truncate text-[14.5px] font-semibold text-ink">{v.title}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {[v.client, t(`${v.shots} shots from the script`, `${v.shots} ${v.shots <= 1 ? "plan tiré" : "plans tirés"} du script`), v.approved ? null : t("script not approved yet", "script pas encore approuvé")].filter(Boolean).join(" · ")}
                  </p>
                </div>
                {v.next && (
                  <span className="text-[12.5px] text-ink-2">
                    <LocalDate value={new Date(v.next).toISOString()} preset="short" />
                  </span>
                )}
                <FilmItButton videoId={v.id} size="sm" variant={v.film ? "secondary" : "primary"} label={v.film ? t("Continue filming", "Continuer le tournage") : t("Film it", "Filmer")} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {toShoot.length > 0 && sessions?.length ? <h2 className="kicker mb-2.5">{t("Films", "Tournages")}</h2> : null}
      {!sessions?.length ? (
        <>
          <EmptyState title={t("No film yet", "Aucun tournage")}>{t("Start one: you only need your phone.", "Commencez-en un : il ne vous faut que votre téléphone.")}</EmptyState>
          <ol className="mx-auto mt-6 grid max-w-[760px] gap-3 @min-[44rem]:grid-cols-3">
            {[
              ["1", t("Pick a story and your places", "Choisissez une histoire et vos lieux"), t("Nine shots are planned for you.", "Neuf plans sont prévus pour vous.")],
              ["2", t("Film one shot at a time", "Filmez un plan à la fois"), t("Each take is checked: framing, light, steadiness.", "Chaque prise est vérifiée : cadrage, lumière, stabilité.")],
              ["3", t("Your clips are sorted", "Vos clips sont classés"), t("By beat and by place, named for the edit.", "Par étape et par lieu, nommés pour le montage.")],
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
                    <p className="truncate text-[12.5px] text-muted">{[viewer.role !== "client" ? (s.clients?.name ?? t("The studio", "Le studio")) : null, plan.source === "script" ? t("From the script", "Tiré du script") : plan.story && localStory(plan.story, t.lang).name, plan.places?.map((p) => placeName(p, t.lang)).join(", ")].filter(Boolean).join(" · ")}</p>
                  </div>
                  <span className="flex w-[120px] items-center gap-2">
                    <span className="h-[5px] flex-1 rounded-full bg-white/[0.08]">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${(Math.min(kept, total) / total) * 100}%` }} />
                    </span>
                    <span className="text-[12px] text-muted tabular-nums">
                      {Math.min(kept, total)}/{total}
                    </span>
                  </span>
                  <Badge tone={s.status === "done" ? "success" : "accent"}>{s.status === "done" ? t("Footage ready", "Images prêtes") : t("Filming", "En tournage")}</Badge>
                  <span className="w-[92px] text-right text-[12.5px] text-muted">
                    <LocalDate value={s.created_at} preset="short" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* What the director knows: the shot recipes it films with, folded away. */}
      <details className="group frost mt-7 rounded-[18px] px-4 py-3.5">
        <summary className="flex cursor-pointer list-none items-center gap-2.5 [&::-webkit-details-marker]:hidden">
          <GraduationCap size={18} className="shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold text-ink">{t("The director's skills", "Les savoir-faire du réalisateur")}</span>
            <span className="block text-[12.5px] text-muted">{t(`${SKILL_LIST.length} ways a professional films a shot, used on set`, `${SKILL_LIST.length} façons de filmer comme un pro, utilisées en tournage`)}</span>
          </span>
          <ChevronDown size={17} className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <ul className="mt-3.5 grid gap-2 @min-[44rem]:grid-cols-2">
          {SKILL_LIST.map((skill) => (
            <li key={skill.id} className="rounded-[14px] bg-white/[0.05] px-3.5 py-2.5">
              <p className="text-[13.5px] font-semibold text-ink">{t(skill.name)}</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{t(skill.why)}</p>
            </li>
          ))}
        </ul>
      </details>
    </WindowPage>
  );
}
