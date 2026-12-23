import type { Metadata } from "next";
import { requireRole, displayName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { ROLE_LABEL } from "@/lib/workflow";
import { Badge, Card, CardHeader, PageHeader, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { clientFaces } from "@/lib/client-pictures";
import { SegmentedNav } from "@/components/segmented";
import { LocalDate } from "@/components/local-date";
import { WindowPage } from "@/components/desktop/window-page";
import { AddMemberForm } from "./add-member-form";
import { MemberActions } from "./member-actions";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Team", "Équipe") };
}

type Show = "all" | "studio" | "clients" | "paused";

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const t = await getT();
  const viewer = await requireRole("admin");
  const { show: asked } = await searchParams;
  const show: Show = asked === "studio" || asked === "clients" || asked === "paused" ? asked : "all";
  const supabase = await createClient();
  const [{ data: people }, { data: clients }, { data: auth }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, paused_at, client_id, client:clients!profiles_client_id_fkey(name)").order("role").order("full_name"),
    supabase.from("clients").select("id, name").order("name"),
    // When each person last signed in (the studio is small: one page is everyone).
    (await agencyDb()).auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const lastSeen = new Map((auth?.users ?? []).map((u) => [u.id, u.last_sign_in_at ?? null]));
  const all = people ?? [];
  const list = all.filter((p) => (show === "studio" ? p.role !== "client" : show === "clients" ? p.role === "client" : show === "paused" ? !!p.paused_at : true));
  const paused = all.filter((p) => p.paused_at).length;
  const [{ product }, faces] = await Promise.all([getBrand(), clientFaces()]);

  return (
    <WindowPage>
      <PageHeader
        title={t("Team", "Équipe")}
        description={t(`Everyone who uses ${product}. Each role sees only what it needs.`, `Tous ceux qui utilisent ${product}. Chaque rôle ne voit que ce dont il a besoin.`)}
      />
      <div className="mb-5">
        <SegmentedNav
          active={show}
          items={[
            { key: "all", label: t("Everyone", "Tout le monde"), href: "/team", count: all.length },
            { key: "studio", label: t("Studio", "Studio"), href: "/team?show=studio", count: all.filter((p) => p.role !== "client").length },
            { key: "clients", label: t("Clients", "Clients"), href: "/team?show=clients", count: all.filter((p) => p.role === "client").length },
            ...(paused ? [{ key: "paused", label: t("Paused", "En pause"), href: "/team?show=paused", count: paused }] : []),
          ]}
        />
      </div>
      <div className="grid grid-cols-1 gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          {list.length === 0 ? (
            <p className="px-5 py-8 text-center text-[13.5px] text-muted">{t("Nobody here.", "Personne ici.")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((p) => {
                const seen = lastSeen.get(p.id);
                return (
                  <li key={p.id} className={cx("flex flex-col gap-3 px-5 py-3.5 @min-[40rem]:flex-row @min-[40rem]:items-start", p.paused_at && "opacity-75")}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <PageFace src={(p.client_id && faces.get(p.client_id)) || null} name={displayName(p)} size={34} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-ink">{displayName(p)}</span>
                          {p.id === viewer.id && <span className="text-[12px] text-muted">{t("(you)", "(vous)")}</span>}
                        </div>
                        <div className="truncate text-xs text-muted">
                          {p.email}
                          {seen ? <LocalDate value={seen} preset="short" prefix={t(" · last signed in ", " · dernière connexion le ")} /> : t(" · never signed in", " · jamais connecté")}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 @min-[40rem]:pt-1">
                      {p.paused_at && <Badge tone="warning">{t("Paused", "En pause")}</Badge>}
                      <Badge tone={p.role === "admin" ? "accent" : "neutral"}>
                        {t(ROLE_LABEL[p.role])}
                        {p.client && ` · ${p.client.name}`}
                      </Badge>
                    </div>
                    <div className="@min-[40rem]:w-auto">
                      <MemberActions userId={p.id} name={displayName(p)} email={p.email} paused={!!p.paused_at} self={p.id === viewer.id} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="h-fit">
          <CardHeader title={t("Add someone", "Ajouter une personne")} description={t("They sign in with their email and the password you set here.", "La personne se connecte avec son courriel et le mot de passe choisi ici.")} />
          <div className="p-5">
            <AddMemberForm clients={clients ?? []} />
          </div>
        </Card>
      </div>
    </WindowPage>
  );
}
