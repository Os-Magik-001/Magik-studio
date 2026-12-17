import Link from "next/link";
import type { Metadata } from "next";
import { FolderOpen } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { NewClientForm } from "./new-client-form";
import { DeleteButton } from "@/components/delete-button";
import { deleteClient } from "@/app/actions/studio";
import { clientAsk } from "@/lib/delete-words";
import { clientHolds } from "@/lib/remove";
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
  const [{ data: clients }, holds] = await Promise.all([
    supabase.from("clients").select("id, name, videos(id, status)").order("name"),
    manager ? agencyDb().then((db) => clientHolds(db)) : null,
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
            <ul className="grid gap-3 @min-[40rem]:grid-cols-2">
              {clients.map((c) => {
                const open = c.videos.filter((v) => v.status !== "delivered").length;
                const review = c.videos.filter((v) => v.status === "client_review").length;
                return (
                  <li key={c.id} className="flex flex-wrap items-start gap-2 rounded-xl frost p-2 transition-colors hover:border-line-strong">
                    <Link href={`/clients/${c.id}`} className="flex min-w-0 flex-1 items-start gap-3 rounded-lg p-2">
                      <FolderOpen size={18} strokeWidth={1.5} className="mt-0.5 text-muted" aria-hidden />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink">{c.name}</div>
                        <div className="mt-0.5 text-[13px] text-muted">
                          {t(`${open} in progress`, `${open} en cours`)}
                          {review > 0 && ` · ${t(`${review} with client`, `${review} chez le client`)}`}
                        </div>
                      </div>
                    </Link>
                    {manager && <DeleteButton action={deleteClient} field="clientId" id={c.id} bin className="mt-1" typed={c.name} label={t(`Delete ${c.name}`, `Supprimer ${c.name}`)} ask={clientAsk(t, holds?.get(c.id))} />}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {viewer.role === "admin" && (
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
