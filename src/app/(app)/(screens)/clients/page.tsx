import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { ClientList } from "./client-list";
import { NewClientForm } from "./new-client-form";
import { clientHolds } from "@/lib/remove";
import { clientFaces } from "@/lib/client-pictures";
import { agencyDb } from "@/lib/supabase/agency";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Clients", "Clients") };
}

export default async function ClientsPage() {
  const t = await getT();
  const viewer = await requireRole("admin", "editor");
  const supabase = await createClient();
  const manager = viewer.role === "admin";
  const [{ data: clients }, holds, faces] = await Promise.all([
    supabase.from("clients").select("id, name, from_agency_id, videos(id, status)").order("name"),
    manager ? agencyDb().then((db) => clientHolds(db, viewer.agencyId)) : null,
    clientFaces(),
  ]);

  return (
    <WindowPage>
      <PageHeader
        title={t("Clients", "Clients")}
        description={t("One folder per client: videos, scripts, footage, versions and brand kit.", "Un dossier par client : vidéos, scripts, images, versions et identité de marque.")}
      />
      <div className="grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {!clients?.length ? (
            <EmptyState title={t("No clients yet", "Aucun client")}>
              {viewer.role === "admin" ? t("Add your first client to get started.", "Ajoutez votre premier client pour commencer.") : t("You haven't been assigned to a client yet.", "Aucun client ne vous a encore été assigné.")}
            </EmptyState>
          ) : (
            <ClientList
              manager={manager}
              clients={clients.map((c) => ({
                id: c.id,
                name: c.name,
                face: faces.get(c.id) ?? null,
                open: c.videos.filter((v) => v.status !== "delivered").length,
                review: c.videos.filter((v) => v.status === "client_review").length,
                given: !!c.from_agency_id,
                holds: holds?.get(c.id) ?? null,
              }))}
            />
          )}
        </div>
        {manager && (
          <Card className="h-fit">
            <CardHeader title={t("New client", "Nouveau client")} />
            <div className="p-5">
              <NewClientForm />
            </div>
          </Card>
        )}
      </div>
    </WindowPage>
  );
}
