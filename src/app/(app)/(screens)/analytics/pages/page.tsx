import { requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { appKeys } from "@/lib/analytics/apps";
import { canManage, resolveScope } from "@/lib/analytics/connect";
import { freshness, loadPages, zoneOf } from "@/lib/analytics/data";
import { scopeParam } from "@/lib/analytics/types";
import { Card, CardHeader, LinkButton, PageHeader, cx } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { WindowPage } from "@/components/desktop/window-page";
import { ConnectRows } from "../connect-cards";
import { PagesForm, RemoveSample, SampleButton } from "../tools";

export const metadata: Metadata = { title: "Analytics pages" };

const OUTCOME: Record<string, { tone: "good" | "warn"; text: (from: string) => string }> = {
  done: { tone: "good", text: () => "Connected. Tick your pages, then Save." },
  empty: {
    tone: "warn",
    text: (from) => (from === "google" ? "Signed in, but this Google account has no website, search site or YouTube channel. Try the account that owns them." : "Signed in, but no Page was found. Use the account that manages the Page, and tick it when Facebook asks."),
  },
  cancelled: { tone: "warn", text: () => "Sign-in cancelled. Nothing changed." },
  failed: { tone: "warn", text: () => "The sign-in didn't go through. Try again." },
  refused: { tone: "warn", text: () => "Access was refused. Connect again and accept every permission." },
  "not-ready": { tone: "warn", text: () => "Not open yet: the studio's keys are missing." },
};

// Where pages are connected, chosen and removed.
export default async function AnalyticsPagesPage({ searchParams }: { searchParams: Promise<{ for?: string; connect?: string; from?: string; missed?: string }> }) {
  await requireApp("analytics");
  const viewer = await requireRole("admin", "editor", "client");
  const q = await searchParams;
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
        eyebrow={<Link href={`/analytics?for=${at}`}>Analytics</Link>}
        title="Pages"
        description={scope.name ?? undefined}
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
          {outcome.text(q.from ?? "")}
          {q.missed && ` Missing: ${q.missed.split(",").join(", ")}. Connect again and accept every permission.`}
        </p>
      )}
      {fresh.busy && <AutoRefresh seconds={5} />}

      <div className="flex flex-col gap-5">
        <ConnectRows scope={at} canManage={manage} isManager={viewer.role === "admin"} connections={connections.filter((c) => c.provider !== "sample")} ready={ready} />

        {real.length > 0 && (
          <Card>
            <CardHeader title="Your pages" description={manage ? "Tick the ones to follow." : undefined} />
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
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[13px] text-muted">{sample ? "Example numbers are showing." : "Just looking?"}</span>
            {sample ? <RemoveSample scope={at} /> : <SampleButton scope={at} />}
          </div>
        )}
      </div>
    </WindowPage>
  );
}
