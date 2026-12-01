import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { namesTools } from "@/lib/brand";
import { canManage, configured, resolveScope } from "@/lib/analytics/connect";
import { freshness, loadPages, zoneOf } from "@/lib/analytics/data";
import { scopeParam } from "@/lib/analytics/types";
import { Card, CardHeader, LinkButton, PageHeader, cx } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { ConnectCards } from "../connect-cards";
import { PagesForm, RemoveSample, SampleButton } from "../tools";

export const metadata: Metadata = { title: "Analytics pages" };

const OUTCOME: Record<string, { tone: "good" | "warn"; text: (from: string, namesKeys: boolean) => string }> = {
  done: { tone: "good", text: () => "Connected. Tick the pages to follow below, then save." },
  empty: {
    tone: "warn",
    text: (from) =>
      from === "google"
        ? "Signed in, but this Google account has no website in Google Analytics, no site in Search Console and no YouTube channel. Try the account that owns them."
        : "Signed in, but Facebook listed no Page. Sign in with the account that manages the Page and tick it when Facebook asks. An Instagram account shows up when it is a business or creator account linked to that Page.",
  },
  cancelled: { tone: "warn", text: () => "The sign-in was cancelled. Nothing changed." },
  failed: { tone: "warn", text: () => "The sign-in didn't go through. Try again." },
  refused: { tone: "warn", text: () => "Access was refused. Connect again and accept every permission that is listed." },
  "not-ready": { tone: "warn", text: (_, namesKeys) => (namesKeys ? "This connection needs its keys on the server first (README, Analytics)." : "This connection isn't open yet: it is being set up.") },
};

// Where pages are connected, chosen and removed.
export default async function AnalyticsPagesPage({ searchParams }: { searchParams: Promise<{ for?: string; connect?: string; from?: string; missed?: string }> }) {
  const viewer = await requireRole("admin", "editor", "client");
  const q = await searchParams;
  const scope = await resolveScope(viewer, q.for);
  if (!scope) notFound();
  const [{ accounts, connections }, brand] = await Promise.all([loadPages(scope), getBrand()]);
  const manage = canManage(viewer, scope);
  const at = scopeParam(scope);
  const staff = viewer.role !== "client";
  const namesKeys = staff && namesTools(brand);
  const outcome = q.connect ? OUTCOME[q.connect] : undefined;
  const sample = connections.some((c) => c.provider === "sample");
  const real = accounts.filter((a) => !a.sample);
  const fresh = freshness(accounts, connections);
  const whose = staff ? (scope.clientId ? `${scope.name}'s pages` : `${brand.studio}'s own pages`) : "your pages";

  return (
    <WindowPage>
      <PageHeader
        eyebrow={<Link href={`/analytics?for=${at}`}>Analytics</Link>}
        title="Pages"
        description={`Connect ${whose}, choose the ones to follow, or remove a connection. Everything is read only.`}
        actions={
          accounts.some((a) => a.active) ? (
            <LinkButton href={`/analytics?for=${at}`} variant="primary">
              See the numbers
            </LinkButton>
          ) : undefined
        }
      />

      {outcome && (
        <p role="status" className={cx("mb-5 rounded-[16px] px-4 py-3 text-[13px] leading-relaxed text-ink", outcome.tone === "good" ? "bg-success-soft" : "bg-warning-soft")}>
          {outcome.text(q.from ?? "", namesKeys)}
          {q.missed && ` Not included: ${q.missed.split(",").join(", ")}. Connect again and accept every permission to add ${q.missed.includes(",") ? "them" : "it"}.`}
        </p>
      )}
      {fresh.busy && <AutoRefresh seconds={5} />}

      <div className="flex flex-col gap-5">
        <ConnectCards scope={at} canManage={manage} connections={connections.filter((c) => c.provider !== "sample")} ready={{ meta: configured("meta"), google: configured("google") }} namesKeys={namesKeys} />

        {real.length > 0 && (
          <Card>
            <CardHeader title="Pages to follow" description={manage ? "Only the ticked pages are read each day and shown in Analytics." : "The pages that are read each day."} />
            <div className="p-5">
              {manage ? (
                <PagesForm scope={at} zone={zoneOf(accounts)} pages={real.map((a) => ({ id: a.id, kind: a.kind, name: a.name, handle: a.handle, picture: a.picture_url, active: a.active, followers: a.followers, error: a.sync_error }))} />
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
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-dashed border-white/[0.12] px-5 py-4">
            <p className="max-w-xl text-[13px] leading-relaxed text-muted">
              {sample ? "Example numbers are showing for these pages. They are made up, and marked as an example everywhere." : "Example numbers show the app filled in before any real page is connected. They are made up, clearly marked, and removed in one click."}
            </p>
            {sample ? <RemoveSample scope={at} /> : <SampleButton scope={at} />}
          </section>
        )}
      </div>
    </WindowPage>
  );
}
