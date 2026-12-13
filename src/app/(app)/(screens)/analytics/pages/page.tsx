import { requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { appKeys } from "@/lib/analytics/apps";
import { canManage, resolveScope } from "@/lib/analytics/connect";
import { freshness, loadPages, zoneOf } from "@/lib/analytics/data";
import { readingNote } from "@/lib/analytics/http";
import { scopeParam } from "@/lib/analytics/types";
import { l, type L } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { Card, CardHeader, LinkButton, PageHeader, cx } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { ConnectRows } from "../connect-cards";
import { PagesForm, RemoveSample, SampleButton } from "../tools";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Analytics pages", "Pages des statistiques") };
}

const OUTCOME: Record<string, { tone: "good" | "warn"; text: (from: string) => L }> = {
  done: { tone: "good", text: () => l("Connected. Tick your pages, then Save.", "Connecté. Cochez vos pages, puis Enregistrer.") },
  empty: {
    tone: "warn",
    text: (from) =>
      from === "google"
        ? l("Signed in, but this Google account has no website, search site or YouTube channel. Try the account that owns them.", "Connecté, mais ce compte Google n'a ni site web, ni site dans la recherche, ni chaîne YouTube. Essayez le compte qui les possède.")
        : l("Signed in, but no Page was found. Use the account that manages the Page, and tick it when Facebook asks.", "Connecté, mais aucune Page trouvée. Utilisez le compte qui gère la Page, et cochez-la quand Facebook le demande."),
  },
  cancelled: { tone: "warn", text: () => l("Sign-in cancelled. Nothing changed.", "Connexion annulée. Rien n'a changé.") },
  failed: { tone: "warn", text: () => l("The sign-in didn't go through. Try again.", "La connexion n'a pas abouti. Réessayez.") },
  refused: { tone: "warn", text: () => l("Access was refused. Connect again and accept every permission.", "L'accès a été refusé. Connectez-vous à nouveau et acceptez toutes les autorisations.") },
  "not-ready": { tone: "warn", text: () => l("Not open yet: the studio's keys are missing.", "Pas encore ouvert : les clés du studio manquent.") },
};

// Where pages are connected, chosen and removed.
export default async function AnalyticsPagesPage({ searchParams }: { searchParams: Promise<{ for?: string; connect?: string; from?: string; missed?: string }> }) {
  await requireApp("analytics");
  const viewer = await requireRole("admin", "editor", "client");
  const q = await searchParams;
  const t = await getT();
  const scope = await resolveScope(viewer, q.for);
  if (!scope) notFound();
  const [{ accounts, connections }, keys] = await Promise.all([loadPages(scope), appKeys(viewer.agencyId)]);
  const ready = { meta: { on: !!keys.meta, own: !!keys.meta?.own }, google: { on: !!keys.google, own: !!keys.google?.own } };
  const manage = canManage(viewer, scope);
  const at = scopeParam(scope);
  const outcome = q.connect ? OUTCOME[q.connect] : undefined;
  const sample = connections.some((c) => c.provider === "sample");
  const real = accounts.filter((a) => !a.sample);
  const fresh = freshness(accounts, connections);

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href={`/analytics?for=${at}`}>{t("Analytics", "Statistiques")}</Link>}
        title={t("Pages", "Pages")}
        description={scope.name ?? undefined}
        actions={
          accounts.some((a) => a.active) ? (
            <LinkButton href={`/analytics?for=${at}`} variant="primary">
              {t("See the numbers", "Voir les chiffres")}
            </LinkButton>
          ) : undefined
        }
      />

      {outcome && (
        <p role="status" className={cx("mb-5 rounded-[16px] px-4 py-3 text-[13px] leading-relaxed text-ink", outcome.tone === "good" ? "bg-success-soft" : "bg-warning-soft")}>
          {t(outcome.text(q.from ?? ""))}
          {q.missed && t(` Missing: ${q.missed.split(",").join(", ")}. Connect again and accept every permission.`, ` Manquant : ${q.missed.split(",").join(", ")}. Connectez-vous à nouveau et acceptez toutes les autorisations.`)}
        </p>
      )}
      {fresh.busy && <AutoRefresh seconds={5} />}

      <div className="flex flex-col gap-5">
        <ConnectRows scope={at} canManage={manage} isManager={viewer.role === "admin"} connections={connections.filter((c) => c.provider !== "sample")} ready={ready} />

        {real.length > 0 && (
          <Card>
            <CardHeader title={t("Your pages", "Vos pages")} description={manage ? t("Tick the ones to follow.", "Cochez celles à suivre.") : undefined} />
            <div className="p-5">
              {manage ? (
                <PagesForm scope={at} zone={zoneOf(accounts)} pages={real.map((a) => ({ id: a.id, kind: a.kind, name: a.name, handle: a.handle, picture: a.picture_url, active: a.active, followers: a.followers, error: readingNote(a.sync_error, t.lang) }))} />
              ) : (
                <ul className="flex flex-col gap-1.5 text-[13.5px] text-ink-2">
                  {real.filter((a) => a.active).map((a) => (
                    <li key={a.id}>{a.name}</li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        )}

        {viewer.role === "admin" && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[13px] text-muted">{sample ? t("Example numbers are showing.", "Des chiffres d'exemple sont affichés.") : t("Just looking?", "Simple curiosité ?")}</span>
            {sample ? <RemoveSample scope={at} /> : <SampleButton scope={at} />}
          </div>
        )}
      </div>
    </WindowPage>
  );
}
