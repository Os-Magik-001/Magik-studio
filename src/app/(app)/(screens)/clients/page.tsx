import Link from "next/link";
import type { Metadata } from "next";
import { FolderOpen } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { NewClientForm } from "./new-client-form";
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
  const { data: clients } = await supabase
    .from("clients")
    .select("id, name, videos(id, status)")
    .order("name");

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
                  <li key={c.id}>
                    <Link
                      href={`/clients/${c.id}`}
                      className="flex items-start gap-3 rounded-xl frost p-4 transition-colors hover:border-line-strong"
                    >
                      <FolderOpen size={18} strokeWidth={1.5} className="mt-0.5 text-muted" aria-hidden />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink">{c.name}</div>
                        <div className="mt-0.5 text-[13px] text-muted">
                          {t(`${open} in progress`, `${open} en cours`)}
                          {review > 0 && ` · ${t(`${review} with client`, `${review} chez le client`)}`}
                        </div>
                      </div>
                    </Link>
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
