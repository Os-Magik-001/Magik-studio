import type { Metadata } from "next";
import { clientFaces } from "@/lib/client-pictures";
import { getT } from "@/lib/i18n-server";
import { followViewer, loadFollow } from "@/lib/service/follow-data";
import { WindowPage } from "@/components/desktop/window-page";
import { ServiceShell } from "../shell";
import { VideoList } from "./list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Videos and scripts", "Vidéos et scripts") };
}

// Every client's videos and scripts, the ones that wait for the client's word first.
// `client`: only theirs.
export default async function ServiceVideos({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const [{ viewer }, { client }] = await Promise.all([followViewer(), searchParams]);
  const [rows, faces] = await Promise.all([loadFollow(viewer), clientFaces()]);
  return (
    <WindowPage>
      <ServiceShell active="videos">
        <VideoList key={client ?? "all"} rows={rows.map((r) => ({ ...r, face: faces.get(r.client.id) ?? null }))} client={rows.some((r) => r.client.id === client) ? client! : null} />
      </ServiceShell>
    </WindowPage>
  );
}
