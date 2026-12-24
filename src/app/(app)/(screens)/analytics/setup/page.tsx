import { requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { appKeys } from "@/lib/analytics/apps";
import { resolveScope } from "@/lib/analytics/connect";
import { scopeParam } from "@/lib/analytics/types";
import { getT } from "@/lib/i18n-server";
import { PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { SetupGuide } from "./guide";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Analytics set up", "Configuration des statistiques") };
}

// The studio's keys, entered once by a studio manager: a guide that says where to click at Meta
// or Google, what to copy, and where to paste it.
export default async function AnalyticsSetupPage({ searchParams }: { searchParams: Promise<{ p?: string; for?: string }> }) {
  await requireApp("analytics");
  const viewer = await requireRole("admin");
  const q = await searchParams;
  const t = await getT();
  const provider = q.p === "google" ? "google" : "meta";
  const scope = await resolveScope(viewer, q.for);
  if (!scope) notFound();
  const at = scopeParam(scope);
  const [keys, origin] = await Promise.all([appKeys(viewer.agencyId), siteOrigin()]);
  const mine = provider === "meta" ? keys.meta : keys.google;

  return (
    <WindowPage>
      <div className="sheet">
      <PageHeader
        eyebrow={<Link href={`/analytics/pages?for=${at}`}>{t("Analytics · Pages", "Statistiques · Pages")}</Link>}
        title={provider === "meta" ? t("Set up Instagram and Facebook", "Configurer Instagram et Facebook") : t("Set up Website, Google Search and YouTube", "Configurer Site web, Recherche Google et YouTube")}
        description={t("Once for the whole studio. About 10 minutes.", "Une fois pour tout le studio. Environ 10 minutes.")}
      />
      <SetupGuide key={provider} provider={provider} scope={at} address={`${origin}/api/connect/${provider}/callback`} savedId={mine?.own ? mine.id : null} fromServer={!!mine && !mine.own} />
      </div>
    </WindowPage>
  );
}
