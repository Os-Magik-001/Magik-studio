import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Phone } from "lucide-react";
import { getViewer } from "@/lib/auth";
import { getBrand, requireApp } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { canCall } from "@/lib/phone/line";
import { clientService, loadDesk, serviceViewer } from "@/lib/service/data";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { AskCall } from "./ask";
import { ServiceDesk } from "./desk";
import { ServiceShell } from "./shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Client service", "Service client") };
}

// The clock, read once per request.
const nowMs = () => Date.now();

// The client service. For the team: who to call, why, and the call itself. For a client: a way
// to be called. `client`: the one a notice, the desktop or their own page opened.
export default async function ServicePage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requireApp("service");
  const [viewer, brand, t, { client }] = await Promise.all([getViewer(), getBrand(), getT(), searchParams]);
  if (viewer.role === "client" && viewer.clientId)
    return (
      <WindowPage>
        <AutoRefresh seconds={60} />
        <AskCall data={await clientService(viewer.clientId, viewer.agencyId)} studio={brand.studio} />
      </WindowPage>
    );

  await serviceViewer();
  const [desk, inApp] = await Promise.all([loadDesk(viewer, nowMs()), canCall(viewer.agencyId)]);
  const items = desk.clients.filter((c) => c.why);
  const pick = desk.clients.find((c) => c.id === client) ?? null;
  const setUp = viewer.role === "admin" && !inApp && !brand.hiddenApps.includes("crm");
  return (
    <WindowPage>
      <ServiceShell active="call" fill={!!(items.length || pick)}>
        <AutoRefresh seconds={45} />
        <ServiceDesk
          items={items}
          pick={pick}
          clients={desk.clients.length}
          inApp={inApp}
          mayEdit={viewer.role !== "editor"}
          foot={
            setUp && (
              <Link href="/crm/phone" className="call-feed">
                <Phone size={18} className="shrink-0 text-success" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{t("Call from the app: link a number", "Appeler depuis l'app : lier un numéro")}</span>
                <ChevronRight size={17} className="shrink-0 text-muted/60" aria-hidden />
              </Link>
            )
          }
        />
      </ServiceShell>
    </WindowPage>
  );
}
