import type { Metadata } from "next";
import { getT } from "@/lib/i18n-server";
import { loadDesk, serviceViewer } from "@/lib/service/data";
import { WindowPage } from "@/components/desktop/window-page";
import { ServiceShell } from "../shell";
import { ClientList } from "./list";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Client service", "Service client") };
}

// The clock, read once per request.
const nowMs = () => Date.now();

// Every client, to call any of them.
export default async function ServiceClients() {
  const { viewer } = await serviceViewer();
  const desk = await loadDesk(viewer, nowMs());
  const rows = desk.clients.map((c) => ({ id: c.id, name: c.name, contact: c.contact, phone: c.phone, face: c.face, why: c.why, late: c.late, last: c.lines[0]?.at ?? null })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <WindowPage>
      <ServiceShell active="clients" waiting={desk.now}>
        <ClientList rows={rows} />
      </ServiceShell>
    </WindowPage>
  );
}
