import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WindowPage } from "@/components/desktop/window-page";
import { ProductionPages } from "@/components/production/pages";
import { requireRole } from "@/lib/auth";
import { clientFaces } from "@/lib/client-pictures";
import { getT } from "@/lib/i18n-server";
import { isStep } from "@/lib/production-steps";
import { loadProduction } from "@/lib/production-view";
import { clientTitle } from "@/lib/titles";

type Props = { params: Promise<{ clientId: string }>; searchParams: Promise<{ step?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  return clientTitle((await params).clientId, t("Production", "Production"), t(" · Production", " · Production"));
}

// A client's production, one step per page: the brand, the month, the scripts, the shoot, the
// edit. `?step=plan` opens on that one; otherwise it opens on what is next.
export default async function ProductionPage({ params, searchParams }: Props) {
  const [{ clientId }, { step }] = await Promise.all([params, searchParams]);
  const viewer = await requireRole("admin", "editor");
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) notFound();
  const [p, faces] = await Promise.all([loadProduction(clientId, viewer), clientFaces()]);
  if (!p) notFound();
  return (
    <WindowPage>
      <ProductionPages p={p} face={faces.get(clientId) ?? null} start={isStep(step) ? step : null} />
    </WindowPage>
  );
}
