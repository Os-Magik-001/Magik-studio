import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ClipRoom } from "@/components/clips/room";
import { WindowPage } from "@/components/desktop/window-page";
import { clipsViewer, loadClip } from "@/lib/clips/data";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { FranchiseShell as BigShell } from "../../../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Clip", "Clip") };
}

export default async function ClipPage({ params }: { params: Promise<{ projectId: string; clipId: string }> }) {
  await clipsViewer();
  const { projectId, clipId } = await params;
  const clip = await loadClip(projectId, clipId);
  if (!clip) notFound();
  const waiting = clip.state === "queued" || clip.state === "making" || clip.wanted;
  return (
    <WindowPage>
      {waiting && <AutoRefresh seconds={5} />}
      <BigShell title={clip.projectTitle} back={{ href: `/clips/${projectId}`, label: l("All the clips", "Tous les clips") }}>
        <div className="crm-body">
          <ClipRoom key={clip.id} clip={clip} />
        </div>
      </BigShell>
    </WindowPage>
  );
}
