import { getBrand, requireApp } from "@/lib/brand-server";
import { FilmItButton } from "@/components/director/film-button";
import { videoTitle } from "@/lib/titles";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Check, UploadCloud } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { clientVideo } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";
import { footageDone } from "@/lib/shoots/footage-data";
import { parseShotList, FORMAT_LABEL } from "@/lib/workflow";
import { Card, CardHeader, EmptyState, LinkButton, PageHeader, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { clientFaces } from "@/lib/client-pictures";
import { toggleShot } from "@/app/actions/workflow";
import { LocalDate } from "@/components/local-date";
import { ShootPlanView } from "@/components/agents/views";
import { asShootPlan } from "@/lib/agent-types";
import { readBeats } from "@/lib/script-view";
import { ScriptDocument } from "@/components/scripts/script-document";
import { ScriptPdfLink } from "@/components/scripts/pdf-link";
import { ScriptStatusBadge } from "@/components/status";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata({ params }: { params: Promise<{ videoId: string }> }): Promise<Metadata> {
  const [{ videoId }, t] = await Promise.all([params, getT()]);
  return videoTitle(videoId, t("Shoot", "Tournage"), t("Shoot · ", "Tournage · "));
}

export default async function ShootDetail({ params }: { params: Promise<{ videoId: string }> }) {
  const t = await getT();
  await requireApp("shoots");
  const { videoId } = await params;
  await requireRole("videographer", "admin");
  const video = await clientVideo(videoId);
  if (!video) notFound();

  const supabase = await createClient();
  const [{ data: client }, { data: script }, { data: shoots }, { data: footage }] = await Promise.all([
    supabase.from("clients").select("name").eq("id", video.client_id).single(),
    supabase.from("scripts").select("body, beats, shot_list, status, shoot_plan").eq("video_id", videoId).maybeSingle(),
    supabase.from("shoots").select("*").eq("video_id", videoId).order("starts_at"),
    supabase.from("footage").select("id").eq("video_id", videoId),
  ]);
  const shots = parseShotList(script?.shot_list);
  const doneCount = shots.filter((s) => s.done).length;
  const plan = asShootPlan(script?.shoot_plan);
  const done = footageDone(video);
  // The Director films this video from its script, shot by shot, unless the studio turned it off.
  const director = !(await getBrand()).hiddenApps.includes("director");

  return (
    <WindowPage>
      <PageHeader
        eyebrow={
          <Link href="/shoots" className="hover:text-ink">
            {t("Shoots", "Tournages")}
          </Link>
        }
        lead={<PageFace src={(await clientFaces()).get(video.client_id) ?? null} name={client?.name ?? "?"} size={52} />}
        title={video.title}
        description={`${client?.name} · ${t(FORMAT_LABEL[video.format])} · ${video.aspect}`}
        actions={director && script ? <FilmItButton videoId={video.id} /> : undefined}
      />
      <div className="grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title={t("Shot list", "Liste de plans")}
              description={shots.length ? t(`${doneCount} of ${shots.length} captured`, `${doneCount} sur ${shots.length} tourné${doneCount > 1 ? "s" : ""}`) : undefined}
            />
            {!script ? (
              <div className="p-5">
                <EmptyState title={t("The script isn't ready yet", "Le script n'est pas encore prêt")}>
                  {t("The script, the shot list and the shoot plan show here once it goes to the client.", "Le script, la liste de plans et le plan de tournage s'affichent ici dès qu'il est envoyé au client.")}
                </EmptyState>
              </div>
            ) : shots.length === 0 ? (
              <p className="p-5 text-sm text-muted">{t("No shot list on this script. Follow the script below.", "Ce script n'a pas de liste de plans. Suivez le script ci-dessous.")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {shots.map((s, i) => (
                  <li key={i}>
                    <form action={toggleShot}>
                      <input type="hidden" name="videoId" value={video.id} />
                      <input type="hidden" name="index" value={i} />
                      <button className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-surface-2">
                        <span
                          className={cx(
                            "mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-xl border",
                            s.done ? "border-success bg-success text-white" : "border-line-strong",
                          )}
                          aria-hidden
                        >
                          {s.done && <Check size={13} strokeWidth={3} />}
                        </span>
                        <span className={cx("text-sm", s.done ? "text-muted line-through" : "text-ink")}>{s.text}</span>
                        <span className="sr-only">{s.done ? t("Mark as not captured", "Marquer comme non tourné") : t("Mark as captured", "Marquer comme tourné")}</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {script?.body.trim() && (
            <Card>
              <CardHeader
                title={t("Script", "Script")}
                description={script.status === "approved" ? t("Approved: ready to shoot.", "Approuvé : prêt à tourner.") : t("Not approved yet: it can still change.", "Pas encore approuvé : il peut encore changer.")}
                actions={
                  <>
                    <ScriptPdfLink videoId={video.id} label={t("PDF with the shoot plan", "PDF avec le plan de tournage")} />
                    <ScriptStatusBadge status={script.status} />
                  </>
                }
              />
              <div className="p-5">
                <ScriptDocument beats={readBeats(script.beats, script.body)} body={script.body} plan={plan} />
              </div>
            </Card>
          )}
          {plan && (
            <Card>
              <CardHeader title={t("Shoot plan", "Plan de tournage")} description={t("Scene by scene: framing, action, lines and what not to forget.", "Scène par scène : cadrage, action, répliques et ce qu'il ne faut pas oublier.")} />
              <div className="p-5">
                <ShootPlanView plan={plan} />
              </div>
            </Card>
          )}
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={t("When & where", "Quand et où")} />
            <div className="flex flex-col gap-3 p-5 text-sm">
              {shoots?.length ? (
                shoots.map((s) => (
                  <div key={s.id}>
                    <div className="font-medium text-ink">
                      <LocalDate value={s.starts_at} preset="full" />
                    </div>
                    {s.location && <div className="text-ink-2">{s.location}</div>}
                    {s.needs && (
                      <div className="mt-1 text-muted">
                        {t("Bring:", "À apporter :")} {s.needs}
                      </div>
                    )}
                    {s.booked_by && <div className="mt-1 text-[12.5px] font-medium text-accent">{t("Booked by the client", "Réservé par le client")}</div>}
                    {s.client_note && (
                      <div className="mt-1 text-ink-2">
                        {t("Client's note:", "Note du client :")} {s.client_note}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-muted">{t("Not scheduled yet.", "Pas encore planifié.")}</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader
              title={t("Footage", "Images")}
              description={done ? t("Handed over.", "Remises.") : footage?.length ? t(footage.length === 1 ? "1 file so far." : `${footage.length} files so far.`, footage.length === 1 ? "1 fichier pour l'instant." : `${footage.length} fichiers pour l'instant.`) : t("Nothing yet.", "Rien encore.")}
            />
            <div className="p-5">
              <LinkButton href={`/shoots/drop/${video.id}`} variant={done ? "secondary" : "primary"} className="w-full">
                <UploadCloud size={17} aria-hidden /> {done ? t("See the files", "Voir les fichiers") : t("Hand over the footage", "Remettre les images")}
              </LinkButton>
            </div>
          </Card>
        </div>
      </div>
    </WindowPage>
  );
}
