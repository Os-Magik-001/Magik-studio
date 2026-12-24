import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WindowPage } from "@/components/desktop/window-page";
import { ShootDropPage } from "@/components/shoots/drop";
import { requireRole } from "@/lib/auth";
import { requireApp } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import { driveServiceEmail } from "@/lib/drive";
import { getT } from "@/lib/i18n-server";
import { shootDrop } from "@/lib/shoots/footage-data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Footage", "Images du tournage") };
}

// The footage of a shoot, one video at a time, opened on this video.
export default async function DropPage({ params }: { params: Promise<{ videoId: string }> }) {
  await requireApp("shoots");
  const { videoId } = await params;
  const viewer = await requireRole("videographer", "admin");
  const [data, faces] = await Promise.all([shootDrop(videoId, viewer), clientFaces()]);
  if (!data) notFound();
  return (
    <WindowPage>
      <ShootDropPage data={data} face={faces.get(data.client.id) ?? null} start={videoId} driveEmail={driveServiceEmail()} />
    </WindowPage>
  );
}
