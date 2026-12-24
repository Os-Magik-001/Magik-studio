import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ChevronLeft, FileText, FolderOpen, Phone } from "lucide-react";
import { asShootPlan } from "@/lib/agent-types";
import { getT } from "@/lib/i18n-server";
import { readBeats } from "@/lib/script-view";
import { STAGES } from "@/lib/service/follow";
import { followViewer, loadFollowed } from "@/lib/service/follow-data";
import { formatTimecode, parseShotList } from "@/lib/workflow";
import { PageFace } from "@/components/analytics/page-face";
import { WindowPage } from "@/components/desktop/window-page";
import { LocalDate } from "@/components/local-date";
import { ScriptPdfLink } from "@/components/scripts/pdf-link";
import { ScriptDocument } from "@/components/scripts/script-document";
import { STAGE_DRAWN } from "@/components/service/stages";
import { cx } from "@/components/ui";
import { Ago } from "../../../crm/ago";
import { ServiceShell } from "../../shell";
import { PassOn } from "./pass-on";

type Params = { params: Promise<{ videoId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ viewer }, { videoId }, t] = await Promise.all([followViewer(), params, getT()]);
  return { title: (await loadFollowed(viewer, videoId))?.title ?? t("Videos and scripts", "Vidéos et scripts") };
}

// One video, for whoever follows it with the client: where it stands and since when, the cut and
// the script as the client has them, what they asked for, and a way to pass on what they say.
export default async function ServiceVideo({ params }: Params) {
  const [{ viewer }, { videoId }, t] = await Promise.all([followViewer(), params, getT()]);
  const v = await loadFollowed(viewer, videoId);
  if (!v) notFound();
  const at = STAGES.findIndex((s) => s.key === v.stage);
  const waiting = v.who === "client";
  const when = v.stage === "shoot" && v.shootAt ? v.shootAt : v.stage === "approved" && v.postAt ? v.postAt : null;
  return (
    <WindowPage>
      <ServiceShell active="videos">
        <div className="mx-auto w-full max-w-[1180px]">
          <Link href="/service/videos" className="crm-back mb-3">
            <ChevronLeft size={21} strokeWidth={2.4} aria-hidden /> {t("All videos", "Toutes les vidéos")}
          </Link>

          <section className="lg rounded-[32px] px-5 py-6 @min-[46rem]:px-7" aria-label={v.title}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-4">
              <PageFace src={v.face} name={v.client.name} size={64} />
              <div className="min-w-0 flex-1 basis-56">
                <h2 className="text-[26px] leading-tight font-bold tracking-[-0.025em] text-balance text-ink">{v.title}</h2>
                <p className="mt-0.5 text-[17px] text-ink-2">{[v.client.name, v.contact].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex w-full shrink-0 gap-2.5 @min-[46rem]:w-auto [&>*]:flex-1 @min-[46rem]:[&>*]:flex-none">
                {viewer.role !== "support" && (
                  <Link href={`/videos/${v.id}`} className="crm-chip h-[50px]!">
                    <FolderOpen size={19} aria-hidden /> {t("Open", "Ouvrir")}
                  </Link>
                )}
                <Link href={`/service?client=${v.client.id}`} className="call-save h-[50px]! gap-2 px-6!">
                  <Phone size={19} fill="currentColor" strokeWidth={0} aria-hidden /> {t("Call", "Appeler")}
                </Link>
              </div>
            </div>

            <ol className="follow-steps" aria-label={t("Steps", "Étapes")}>
              {STAGES.map((s, i) => {
                const past = i < at || v.who === "done";
                return (
                  <li key={s.key} data-state={past ? "past" : i === at ? "now" : "next"} aria-current={i === at ? "step" : undefined} style={{ "--tint": STAGE_DRAWN[s.key].tone } as React.CSSProperties}>
                    <span aria-hidden>{past ? <Check strokeWidth={3} /> : STAGE_DRAWN[s.key].icon}</span>
                    <em>{t(s.label)}</em>
                  </li>
                );
              })}
            </ol>

            <p className="mt-6 text-center text-[22px] font-semibold tracking-[-0.02em] text-balance text-ink" role="status">
              {t(v.say)}
            </p>
            {(v.since || when) && (
              <p className={cx("mt-1 text-center text-[16px]", waiting ? "text-warning" : "text-ink-2")}>
                {v.since ? (
                  <>
                    {t("With the client:", "Chez le client :")} <Ago value={v.since} />
                  </>
                ) : (
                  <>
                    {v.stage === "approved" && t("Posting: ", "Publication : ")}
                    <LocalDate value={when!} preset="when" />
                  </>
                )}
              </p>
            )}
          </section>

          <div className="mt-5 grid items-start gap-5 @min-[60rem]:grid-cols-[minmax(0,1fr)_380px]">
            <section className="lg crm-pane order-2 @container @min-[60rem]:order-1" aria-labelledby="script">
              <div className="mb-4 flex min-h-8 items-center justify-between gap-3">
                <h2 id="script" className="crm-h2">
                  {t("Script", "Script")}
                </h2>
                {v.script && <ScriptPdfLink videoId={v.id} label="PDF" />}
              </div>
              {v.script ? (
                <ScriptDocument beats={readBeats(v.script.beats, v.script.body)} body={v.script.body} plan={asShootPlan(v.script.shoot_plan)} shots={parseShotList(v.script.shot_list).map((s) => s.text)} />
              ) : (
                <div className="flex flex-col items-center px-4 py-12 text-center">
                  <FileText size={34} strokeWidth={1.6} className="text-muted" aria-hidden />
                  <p className="mt-3 text-[18px] font-medium text-ink-2">{t("Not sent to the client yet", "Pas encore envoyé au client")}</p>
                </div>
              )}
            </section>

            <div className="order-1 flex flex-col gap-5 @min-[60rem]:order-2">
              {v.cut?.url && (
                <section className="lg crm-pane" aria-labelledby="cut">
                  <h2 id="cut" className="crm-h2 mb-3.5">
                    {t(`Version ${v.cut.number}`, `Version ${v.cut.number}`)}
                  </h2>
                  <video src={`${v.cut.url}#t=0.5`} controls playsInline preload="metadata" className="mx-auto block h-auto max-h-[520px] w-auto max-w-full rounded-[22px] bg-black" style={{ aspectRatio: v.aspect.replace(":", " / ") }} aria-label={v.title} />
                </section>
              )}
              <PassOn videoId={v.id} ask={v.ask} />
              {v.asked.length > 0 && (
                <section className="lg crm-pane" aria-labelledby="asked">
                  <h2 id="asked" className="crm-h2">
                    {t("What the client said", "Ce que le client a dit")}
                  </h2>
                  <ul className="mt-3 flex flex-col gap-4">
                    {v.asked.slice(0, 12).map((a) => (
                      <li key={a.id} className="border-l-[3px] border-[var(--accent)] pl-3.5">
                        <p className="text-[17px] leading-snug whitespace-pre-line text-ink">{a.body}</p>
                        <p className="mt-1 text-[14px] text-muted">
                          {a.about === "script" ? t("Script", "Script") : `Version ${a.number}${a.ms !== null ? ` · ${formatTimecode(a.ms)}` : ""}`} · <Ago value={a.at} />
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </div>
      </ServiceShell>
    </WindowPage>
  );
}
