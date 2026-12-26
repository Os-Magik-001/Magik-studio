import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { PageFace } from "@/components/analytics/page-face";
import { WindowPage } from "@/components/desktop/window-page";
import { Cover } from "@/components/trials/kit";
import { PlanForm } from "@/components/trials/plan-form";
import { buttonClass, cx } from "@/components/ui";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { firstDay, trialAccounts, trialsViewer, videoChoices, videoToTry } from "@/lib/trials/data";
import { FranchiseShell as BigShell } from "../../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New trial", "Nouvel essai") };
}

// A new trial, one question at a time: whose account, which video, then the form.
export default async function NewTrialPage({ searchParams }: { searchParams: Promise<{ account?: string; video?: string }> }) {
  const viewer = await trialsViewer();
  const [t, q, all] = await Promise.all([getT(), searchParams, trialAccounts(viewer)]);
  const ready = all.filter((a) => a.state === "ready");
  const account = ready.find((a) => a.id === q.account) ?? (ready.length === 1 ? ready[0] : null);
  const back = { href: account ? `/trials?account=${account.id}` : "/trials", label: l("Trial reels", "Reels d'essai") };

  if (!account)
    return (
      <WindowPage>
        <BigShell title={t("New trial", "Nouvel essai")} back={back}>
          <div className="crm-body">
            <section className="mx-auto w-full max-w-[860px]">
              <h2 className="prod-title is-wide text-ink">{ready.length ? t("On which account?", "Sur quel compte ?") : t("No account can post yet.", "Aucun compte ne peut encore publier.")}</h2>
              {ready.length ? (
                <ul className="lg crm-group mt-7">
                  {ready.map((a) => (
                    <li key={a.id}>
                      <Link href={`/trials/new?account=${a.id}`} className="crm-line">
                        <PageFace src={a.picture} name={a.name} size={54} />
                        <span className="crm-line-in">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[19px] font-semibold text-ink">{a.name}</span>
                            <span className="block truncate text-[16px] text-muted">{a.handle}</span>
                          </span>
                          <ChevronRight size={20} aria-hidden className="shrink-0 text-muted/60" />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                viewer.role === "admin" && (
                  <Link href="/trials/connect" className={cx(buttonClass("primary"), "prod-cta mt-8")}>
                    {t("Connect Instagram", "Connecter Instagram")} <ArrowRight size={19} aria-hidden />
                  </Link>
                )
              )}
            </section>
          </div>
        </BigShell>
      </WindowPage>
    );

  const here = `/trials/new?account=${account.id}`;
  const video = q.video ? await videoToTry(q.video, account) : null;
  if (video) {
    return (
      <WindowPage>
        <BigShell title={video.title} lead={<PageFace src={account.picture} name={account.name} size={46} />} back={back}>
          <div className="crm-body">
            <PlanForm key={video.id} account={{ id: account.id, handle: account.handle, followers: account.followers, zone: account.zone }} video={video} day={firstDay(account.zone)} back={here} />
          </div>
        </BigShell>
      </WindowPage>
    );
  }

  const choices = await videoChoices(account);
  return (
    <WindowPage>
      <BigShell title={t("Which video?", "Quelle vidéo ?")} lead={<PageFace src={account.picture} name={account.name} size={46} />} back={back}>
        <div className="crm-body">
          {choices.length ? (
            <ul className="trial-wall">
              {choices.map((v) => (
                <li key={v.id}>
                  <Link href={`${here}&video=${v.id}`} className="trial-pick group">
                    <Cover cover={v.cover} video={v.video} className="aspect-[9/16] w-full rounded-[24px]" />
                    <span className="mt-3 line-clamp-2 px-1 text-[17px] leading-snug font-semibold text-ink">{v.title}</span>
                    {v.tried && (
                      <span className="absolute top-3 left-3 rounded-full bg-black/65 px-3 py-1 text-[14px] font-semibold text-white">{v.tried === "out" ? t("Already tried", "Déjà essayée") : t("Planned", "Prévue")}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center py-14 text-center">
              <h2 className="prod-title is-wide max-w-[20ch] text-ink">{account.clientId ? t("No approved video yet.", "Aucune vidéo approuvée pour l'instant.") : t("No finished video yet.", "Aucune vidéo terminée pour l'instant.")}</h2>
              {account.clientId && <p className="mt-3 text-[18px] text-muted">{t("Videos show here once the client approves them.", "Les vidéos arrivent ici quand le client les approuve.")}</p>}
            </div>
          )}
        </div>
      </BigShell>
    </WindowPage>
  );
}
