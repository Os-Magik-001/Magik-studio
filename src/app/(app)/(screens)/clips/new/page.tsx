import type { Metadata } from "next";
import { NewClipsForm } from "@/components/clips/new-form";
import { WindowPage } from "@/components/desktop/window-page";
import { clipClients, clipsViewer, filmedVideos } from "@/lib/clips/data";
import { driveConfigured, driveServiceEmail } from "@/lib/drive";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { FranchiseShell as BigShell } from "../../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New clips", "Nouveaux clips") };
}

export default async function NewClipsPage({ searchParams }: { searchParams: Promise<{ for?: string; video?: string }> }) {
  await clipsViewer();
  const [t, q, clients, videos] = await Promise.all([getT(), searchParams, clipClients(), filmedVideos()]);
  const video = videos.find((v) => v.id === q.video) ?? null;
  const first = video ? (video.clientId ?? "studio") : q.for === "studio" || clients.some((c) => c.id === q.for) ? q.for! : null;
  return (
    <WindowPage>
      <BigShell title={t("New clips", "Nouveaux clips")} back={{ href: "/clips", label: l("Mass clipping", "Clips en masse") }}>
        <div className="crm-body">
          <NewClipsForm key={`${first}:${video?.id}`} clients={clients} videos={videos} first={first} videoId={video?.id ?? null} drive={driveConfigured() ? driveServiceEmail() : null} />
        </div>
      </BigShell>
    </WindowPage>
  );
}
