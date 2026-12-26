import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { PageFace } from "@/components/analytics/page-face";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { Badge, buttonClass, cx } from "@/components/ui";
import { clipsViewer, loadProjects, type Project } from "@/lib/clips/data";
import type { T } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { FranchiseShell as BigShell } from "../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Mass clipping", "Clips en masse") };
}

// The long videos given to the engine, and the clips each one gave.
export default async function ClipsPage() {
  await clipsViewer();
  const [t, projects] = await Promise.all([getT(), loadProjects()]);

  if (!projects.length)
    return (
      <WindowPage>
        <BigShell title={t("Mass clipping", "Clips en masse")}>
          <div className="crm-body items-center justify-center py-14 text-center">
            <Fan posters={["magazine", "clean", "headline"].map((x) => `/clips/${x}-${t.lang}.webp`)} />
            <h2 className="prod-title mt-9 max-w-[16ch] text-ink">{t("One long video in. Many clips out.", "Une longue vidéo entre. Plein de clips sortent.")}</h2>
            <p className="mt-4 max-w-[36ch] text-[19px] text-balance text-muted">{t("A podcast, an interview, a talk. You keep the clips you like.", "Un podcast, une entrevue, une conférence. Vous gardez les clips qui vous plaisent.")}</p>
            <Link href="/clips/new" className={cx(buttonClass("primary"), "prod-cta mt-9")}>
              {t("Give a video", "Donner une vidéo")} <ArrowRight size={19} aria-hidden />
            </Link>
          </div>
        </BigShell>
      </WindowPage>
    );

  const busy = projects.some((p) => p.state === "waiting" || p.state === "working");
  return (
    <WindowPage>
      <AutoRefresh seconds={busy ? 10 : 60} />
      <BigShell
        title={t("Mass clipping", "Clips en masse")}
        action={
          <Link href="/clips/new" aria-label={t("New clips", "Nouveaux clips")} title={t("New clips", "Nouveaux clips")} className="crm-round">
            <Plus size={24} aria-hidden />
          </Link>
        }
      >
        <div className="crm-body">
          <ul className="clip-projects">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/clips/${p.id}`} className="clip-project lg">
                  <Fan posters={p.posters} />
                  <span className="mt-5 block w-full truncate text-center text-[20px] font-semibold tracking-[-0.02em] text-ink">{p.title}</span>
                  <span className="mt-1 flex max-w-full items-center justify-center gap-2 text-[16px] text-muted">
                    <PageFace src={p.face} name={p.client ?? t("Studio", "Studio")} size={22} />
                    <span className="truncate">{p.client ?? t("The studio", "Le studio")}</span>
                  </span>
                  <span className="mt-4 flex h-8 w-full items-center justify-center">
                    <State p={p} t={t} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </BigShell>
    </WindowPage>
  );
}

function State({ p, t }: { p: Project; t: T }) {
  if (p.state === "failed") return <Badge tone="danger">{t("To fix", "À régler")}</Badge>;
  if (p.state !== "done")
    return (
      <span className="flex w-full max-w-[220px] items-center gap-3">
        <span className="clip-tube is-thin flex-1">
          <span style={{ width: `${Math.max(4, p.progress)}%` }} />
        </span>
        <span className="text-[15px] font-semibold text-ink tabular-nums">{p.progress} %</span>
      </span>
    );
  if (p.toSee) return <Badge tone="accent">{p.toSee === 1 ? t("1 clip to see", "1 clip à voir") : t(`${p.toSee} clips to see`, `${p.toSee} clips à voir`)}</Badge>;
  if (p.kept) return <Badge tone="success">{p.kept === 1 ? t("1 kept", "1 gardé") : t(`${p.kept} kept`, `${p.kept} gardés`)}</Badge>;
  return <Badge>{t("Nothing kept", "Rien de gardé")}</Badge>;
}

// Three clips held like cards.
function Fan({ posters }: { posters: string[] }) {
  return (
    <span aria-hidden className="clip-fan">
      {[posters[1], posters[0], posters[2]].map((src, i) => (
        <span key={i} className="clip-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {src && <img src={src} alt="" className="h-full w-full object-cover" />}
        </span>
      ))}
    </span>
  );
}
