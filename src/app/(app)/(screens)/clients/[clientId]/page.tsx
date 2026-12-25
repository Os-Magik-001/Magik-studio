import { clientTitle } from "@/lib/titles";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronRight, PenTool, Phone } from "lucide-react";
import { requireRole, displayName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/storage";
import { FORMAT_LABEL } from "@/lib/workflow";
import { Avatar, Card, CardHeader, EmptyState, LinkButton } from "@/components/ui";
import { ClientHeader } from "@/components/clients/client-header";
import { clientFaces, pictureState } from "@/lib/client-pictures";
import { IconChip } from "@/components/analytics/figures";
import { PageFace } from "@/components/analytics/page-face";
import { LocalDate } from "@/components/local-date";
import { LogoPreview } from "@/components/logo/logo-preview";
import { readLogo } from "@/lib/logo";
import { VideoStatusBadge } from "@/components/status";
import { AutoRefresh } from "@/components/auto-refresh";
import { ReferenceList } from "@/components/references/list";
import { AddReferenceForm } from "@/components/references/add-form";
import {
  BrandKitForm,
  ClientSettingsForm,
  EditorToggle,
  LogoUpload,
  NewVideoForm,
} from "./forms";
import { ResetPasswordButton } from "@/components/password-tools";
import { ProductionCard } from "@/components/production/card";
import { loadProduction } from "@/lib/production-view";
import { InspirationBoard } from "@/components/inspiration/board";
import { loadInspiration } from "@/lib/inspiration/data";
import { DeleteButton } from "@/components/delete-button";
import { deleteClient, deleteVideo } from "@/app/actions/studio";
import { clientAsk, videoAsk } from "@/lib/delete-words";
import { clientHolds } from "@/lib/remove";
import { agencyDb } from "@/lib/supabase/agency";
import { WindowPage } from "@/components/desktop/window-page";
import { AccessActions, WebsiteForm } from "./access-forms";
import { getBrand } from "@/lib/brand-server";
import { openFranchises } from "@/lib/franchise/data";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata({ params }: { params: Promise<{ clientId: string }> }): Promise<Metadata> {
  const t = await getT();
  return clientTitle((await params).clientId, t("Client", "Client"));
}

export default async function ClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const t = await getT();
  const { clientId } = await params;
  const viewer = await requireRole("admin", "editor");
  const brand = await getBrand();
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) notFound();

  const supabase = await createClient();
  const { data: client } = await supabase
    .from("clients")
    .select("id, name, revision_limit, site_status, site_url, site_admin_url, instagram, picture_handle, picture_at, picture_asked_at, from_agency_id")
    .eq("id", clientId)
    .maybeSingle();
  if (!client) notFound();

  const [{ data: videos }, { data: kit }, { data: people }, { data: team }, { data: references }, { data: onboarding }, inspiration, holds, faces, production] = await Promise.all([
    supabase
      .from("videos")
      .select("id, title, status, format, due_on, editor:profiles!videos_editor_id_fkey(full_name, email)")
      .eq("client_id", clientId)
      .eq("internal", false)
      .order("created_at", { ascending: false }),
    supabase.from("brand_kits").select("*").eq("client_id", clientId).maybeSingle(),
    supabase.from("profiles").select("id, full_name, email, role, client_id").order("full_name"),
    supabase.from("client_team").select("user_id").eq("client_id", clientId),
    // References for every video of the client (each video's own are on its page).
    supabase
      .from("reference_videos")
      .select("id, video_id, url, platform, focus, note, status, progress, error, watched, title, owner, duration, stats, analysis, sheets")
      .eq("client_id", clientId)
      .is("video_id", null)
      .order("created_at", { ascending: false }),
    supabase.from("onboardings").select("completed_at").eq("client_id", clientId).maybeSingle(),
    loadInspiration(clientId),
    viewer.role === "admin" ? agencyDb().then((db) => clientHolds(db, viewer.agencyId, clientId)) : null,
    clientFaces(),
    loadProduction(clientId, viewer),
  ]);

  const editors = (people ?? []).filter((p) => p.role === "editor");
  const videographers = (people ?? []).filter((p) => p.role === "videographer");
  const clientUsers = (people ?? []).filter((p) => p.role === "client" && p.client_id === clientId);
  const assigned = new Set((team ?? []).map((m) => m.user_id));
  const logoUrl = kit?.logo_path ? (await signedUrls("brand", [kit.logo_path])).get(kit.logo_path) : undefined;
  const sheetUrls = await signedUrls("references", (references ?? []).flatMap((r) => r.sheets.slice(0, 1)));
  const { data: logoAsk } = await (await agencyDb()).from("logo_requests").select("note, created_at").eq("client_id", clientId).eq("status", "open").maybeSingle();
  // What was drawn from their idea and didn't suit them: the designer starts from there.
  const drawnLogo = logoAsk ? (await readLogo(clientId, client.name)).spec : null;
  // The first studio's owner can hand the client over to a franchise.
  const franchises = viewer.platformAdmin ? await openFranchises() : [];
  const watching = (references ?? []).some((r) => r.status === "queued" || r.status === "running");

  return (
    <WindowPage>
      <ClientHeader
        client={{ id: client.id, name: client.name, instagram: client.instagram }}
        face={faces.get(client.id) ?? null}
        state={pictureState(client)}
        canEdit={viewer.role === "admin"}
        eyebrow={
          <Link href="/clients" className="hover:text-ink">
            {t("Clients", "Clients")}
          </Link>
        }
        summary={`${client.from_agency_id ? t("Given by Magik · ", "Confié par Magik · ") : ""}${t(
          `${videos?.length ?? 0} videos · ${client.revision_limit} revision rounds per video`,
          `${videos?.length ?? 0} ${(videos?.length ?? 0) <= 1 ? "vidéo" : "vidéos"} · ${client.revision_limit} ${client.revision_limit <= 1 ? "tour" : "tours"} de révision par vidéo`,
        )}`}
        actions={
          <>
            {!brand.hiddenApps.includes("service") && (
              <LinkButton href={`/service?client=${client.id}`} variant="primary">
                <Phone size={15} fill="currentColor" strokeWidth={0} aria-hidden /> {t("Call", "Appeler")}
              </LinkButton>
            )}
            {viewer.role === "admin" && <LinkButton href={`/onboarding/${client.id}`}>{t("Onboarding", "Accueil client")}</LinkButton>}
            <LinkButton href={`/agents?client=${client.id}`}>{t("Agents", "Agents")}</LinkButton>
            <LinkButton href={`/clients/${client.id}/brand`}>{t("Brand & strategy", "Marque et stratégie")}</LinkButton>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {logoAsk && (
            <section className="lg flex flex-col gap-5 rounded-[28px] p-6">
              <div className="flex items-start gap-4">
                <IconChip icon={<PenTool />} tone="violet" size={46} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-[21px] leading-tight font-bold tracking-[-0.02em] text-ink">{t("They need a logo", "Un logo à faire")}</h2>
                  <p className="mt-0.5 text-[15px] text-muted">
                    <LocalDate value={logoAsk.created_at} prefix={t("Asked ", "Demandé le ")} preset="short" />
                  </p>
                  {logoAsk.note && <p className="mt-3 text-[17px] whitespace-pre-line text-ink">{logoAsk.note}</p>}
                </div>
                {drawnLogo && <LogoPreview spec={drawnLogo} padding={0.14} className="h-28 w-44 shrink-0 rounded-[18px]" />}
              </div>
              <LogoUpload clientId={client.id} label={t("Upload their logo", "Déposer son logo")} />
            </section>
          )}
          {production && <ProductionCard p={production} />}

          <Card>
            <CardHeader title={t("Videos", "Vidéos")} />
            {!videos?.length ? (
              <div className="p-5">
                <EmptyState title={t("No videos yet", "Aucune vidéo")}>
                  {viewer.role === "admin" ? t("Add the first one below.", "Ajoutez la première ci-dessous.") : t("The studio manager adds videos.", "Le gestionnaire du studio ajoute les vidéos.")}
                </EmptyState>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {videos.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center px-3 hover:bg-surface-2 has-[[role=group]]:pb-3">
                    <Link href={`/videos/${v.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-2 py-3">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{v.title}</span>
                      <span className="text-[13px] text-muted">{t(FORMAT_LABEL[v.format])}</span>
                      {v.editor && <Avatar name={displayName(v.editor)} size={22} />}
                      <VideoStatusBadge status={v.status} />
                    </Link>
                    {viewer.role === "admin" && <DeleteButton action={deleteVideo} field="videoId" id={v.id} bin label={t(`Delete ${v.title}`, `Supprimer ${v.title}`)} ask={videoAsk(t)} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {viewer.role === "admin" && (
            <Card>
              <CardHeader title={t("New video", "Nouvelle vidéo")} description={t("The editor and videographer are told right away.", "Le monteur et le vidéaste sont avertis tout de suite.")} />
              <div className="p-5">
                <NewVideoForm
                  clientId={client.id}
                  editors={editors.map((e) => ({ id: e.id, name: displayName(e) }))}
                  videographers={(await getBrand()).crew ? videographers.map((e) => ({ id: e.id, name: displayName(e) })) : []}
                />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader
              title={t("References for every video", "Références pour toutes les vidéos")}
              description={t("Reels that show the style this client wants, used on all their videos.", "Des reels qui montrent le style voulu par ce client, utilisés pour toutes ses vidéos.")}
            />
            <div className="flex flex-col gap-4 p-5">
              {watching && <AutoRefresh seconds={8} />}
              <ReferenceList items={references ?? []} sheetUrls={sheetUrls} />
              <details className="rounded-xl border border-line p-4" open={!references?.length}>
                <summary className="cursor-pointer text-[13px] font-medium text-accent">{t("Add a reference", "Ajouter une référence")}</summary>
                <div className="mt-4">
                  <AddReferenceForm clientId={client.id} clientName={client.name} />
                </div>
              </details>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("Their inspiration", "Son inspiration")} description={t("Creators and videos the client loves.", "Les créateurs et vidéos que le client aime.")} />
            <div className="p-5">
              <InspirationBoard clientId={client.id} items={inspiration} variant="card" />
            </div>
          </Card>

          <Card>
            <CardHeader
              title={t("Brand kit", "Identité de marque")}
              description={t("Logo, colors, fonts, music and style rules, followed on every script and edit.", "Logo, couleurs, polices, musique et règles de style, suivis dans chaque script et montage.")}
            />
            <div className="p-5">
              <BrandKitForm
                clientId={client.id}
                logoUrl={logoUrl}
                kit={{
                  colors: kit?.colors.join(", ") ?? "",
                  fonts: kit?.fonts.join(", ") ?? "",
                  musicMood: kit?.music_mood ?? "",
                  styleRules: kit?.style_rules ?? "",
                  editStyle: kit?.edit_style ?? "dynamic",
                  graphics: kit?.graphics ?? "templates",
                }}
              />
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          {viewer.role === "admin" && (
            <Card>
              <CardHeader title={t("Settings", "Réglages")} />
              <div className="p-5">
                <ClientSettingsForm clientId={client.id} name={client.name} revisionLimit={client.revision_limit} />
              </div>
            </Card>
          )}

          {viewer.role === "admin" && (
            <Card>
              <CardHeader title={t("Editors", "Monteurs")} description={t("Assigned editors see all of this client's videos.", "Les monteurs assignés voient toutes les vidéos de ce client.")} />
              {editors.length === 0 ? (
                <p className="p-5 text-sm text-muted">
                  {t("No editors on the team yet.", "Aucun monteur dans l'équipe.")}{" "}
                  <Link href="/team" className="text-accent">
                    {t("Add one", "En ajouter un")}
                  </Link>
                  .
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {editors.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-5 py-2.5">
                      <Avatar name={displayName(e)} />
                      <span className="flex-1 truncate text-sm text-ink">{displayName(e)}</span>
                      <EditorToggle clientId={client.id} userId={e.id} assigned={assigned.has(e.id)} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card>
            <CardHeader
              title={t("Client reviewers", "Réviseurs du client")}
              description={t("People at the client who review and approve.", "Les personnes chez le client qui révisent et approuvent.")}
            />
            {clientUsers.length === 0 ? (
              <p className="p-5 text-sm text-muted">
                {viewer.role === "admin" ? (
                  <>
                    {t("None yet.", "Aucun pour l'instant.")}{" "}
                    <Link href="/team" className="text-accent">
                      {t("Invite a reviewer", "Inviter un réviseur")}
                    </Link>
                    .
                  </>
                ) : (
                  t("None yet. The studio manager invites them.", "Aucun pour l'instant. Le gestionnaire du studio les invite.")
                )}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {clientUsers.map((u) => (
                  <li key={u.id} className="flex flex-col gap-2 px-5 py-3">
                    <div className="flex items-center gap-3">
                      <PageFace src={faces.get(client.id) ?? null} name={displayName(u)} size={28} />
                      <div className="min-w-0">
                        <div className="truncate text-sm text-ink">{displayName(u)}</div>
                        <div className="truncate text-xs text-muted">{u.email}</div>
                      </div>
                    </div>
                    {viewer.role === "admin" && <ResetPasswordButton userId={u.id} />}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {viewer.role === "admin" && (
            <Card>
              <CardHeader
                title={t(`Access to ${brand.product}`, `Accès à ${brand.product}`)}
                description={
                  onboarding?.completed_at
                    ? t(`Onboarded: their people use ${brand.product}.`, `Accueilli : son équipe utilise ${brand.product}.`)
                    : onboarding
                      ? t(`Setting up: they finish the setup assistant first.`, `Configuration : son équipe termine d'abord l'assistant.`)
                      : t(`Not onboarded: open their setup or mark them onboarded.`, `Pas encore accueilli : ouvrez sa configuration ou marquez-le comme accueilli.`)
                }
              />
              {!onboarding?.completed_at && (
                <div className="p-5">
                  <AccessActions clientId={client.id} hasSetup={!!onboarding} />
                </div>
              )}
            </Card>
          )}

          {viewer.role === "admin" && (
            <Card>
              <CardHeader title={t("Website", "Site web")} description={t(`The website ${brand.short} made for them, shown in their Website app.`, `Le site web fait par ${brand.short}, affiché dans son app Site web.`)} />
              <div className="p-5">
                <WebsiteForm clientId={client.id} status={client.site_status} url={client.site_url ?? ""} adminUrl={client.site_admin_url ?? ""} />
              </div>
            </Card>
          )}

          {franchises.length > 0 && (
            <Card>
              <CardHeader title={t("Hand over to a franchise", "Confier à une franchise")} />
              <ul className="divide-y divide-line">
                {franchises.map((f) => (
                  <li key={f.id}>
                    <Link href={`/franchises/${f.id}?give=${client.id.replaceAll("-", "")}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-white/[0.04]">
                      <Avatar name={f.name} />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{[f.name, f.city].filter(Boolean).join(" · ")}</span>
                      <ChevronRight size={16} className="text-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {viewer.role === "admin" && (
            <div className="flex justify-end">
              <DeleteButton action={deleteClient} field="clientId" id={client.id} to="/clients" typed={client.name} label={t("Delete this client", "Supprimer ce client")} ask={clientAsk(t, holds?.get(client.id))} />
            </div>
          )}
        </div>
      </div>
    </WindowPage>
  );
}
