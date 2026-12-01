import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Info, Settings2, TriangleAlert } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { namesTools } from "@/lib/brand";
import { siteOrigin } from "@/lib/invites";
import { loadBoard } from "@/lib/analytics/board";
import { canManage, configured, resolveScope, syncSoon } from "@/lib/analytics/connect";
import { freshness, loadScopes } from "@/lib/analytics/data";
import { STALE_MS } from "@/lib/analytics/sync";
import { KIND, PERIODS, isPeriod, scopeParam, type Period } from "@/lib/analytics/types";
import { LinkButton, PageHeader, cx } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocalDate } from "@/components/local-date";
import { SegmentedNav } from "@/components/segmented";
import { WindowPage } from "@/components/desktop/window-page";
import { Audience } from "./audience";
import { ConnectCards } from "./connect-cards";
import { Content } from "./content";
import { Overview } from "./overview";
import { Plan } from "./plan";
import { RefreshButton, RemoveSample, SampleButton, ScopePicker } from "./tools";
import { TABS, type Ctx, type Tab } from "./view";
import { Website } from "./website";

export const metadata: Metadata = { title: "Analytics" };

// The Analytics app: how a client's pages (or the studio's own) are doing on Instagram,
// Facebook, YouTube, their website and Google, what to do about it, and the week's posting plan.
export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ for?: string; tab?: string; days?: string; p?: string; connect?: string }> }) {
  const viewer = await requireRole("admin", "editor", "client");
  const q = await searchParams;
  const staff = viewer.role !== "client";
  const scopes = staff ? await loadScopes() : null;
  // The team lands on the studio's pages, or on the first client that has some.
  const wanted = q.for ?? (scopes && !scopes.studio ? scopes.clients.find((c) => c.pages)?.id : undefined);
  const scope = await resolveScope(viewer, wanted);
  if (!scope) notFound();
  const [board, brand] = await Promise.all([loadBoard(scope), getBrand()]);
  const manage = canManage(viewer, scope);
  const at = scopeParam(scope);
  const days: Period = isPeriod(Number(q.days)) ? (Number(q.days) as Period) : 28;

  const kinds = new Set(board.active.map((a) => a.kind));
  const social = [...kinds].some((k) => KIND[k].social);
  const tabs = TABS.filter((t) => (t.key === "website" ? kinds.has("website") || kinds.has("search") : t.key === "overview" ? true : social));
  const tab: Tab = tabs.find((t) => t.key === q.tab)?.key ?? "overview";
  const link = (patch: Record<string, string | undefined>) => {
    const next = { for: at, tab, days: String(days), p: q.p, ...patch };
    const query = Object.entries(next).filter(([k, v]) => v !== undefined && !(k === "p" && next.tab !== "content"));
    return `/analytics?${new URLSearchParams(query as [string, string][])}`;
  };
  const ctx: Ctx = { board, days, role: viewer.role, scope: at, canManage: manage, link };

  // Numbers a few hours old are read again while the person looks at them.
  const fresh = freshness(board.accounts, board.connections);
  if (fresh.stale && !fresh.busy) syncSoon(await siteOrigin(), viewer.agencyId, scope.clientId, STALE_MS);

  const sample = board.active.some((a) => a.sample);
  const expired = board.connections.filter((c) => c.status === "expired");
  const failing = board.active.filter((a) => a.sync_error);
  const whose = staff ? (scope.clientId ? `${scope.name}'s pages` : `${brand.studio}'s own pages`) : "Your pages";

  return (
    <WindowPage>
      <PageHeader
        title="Analytics"
        description={board.active.length ? `${whose}: what happened, what it means, and what to post next.` : "See how your pages are doing on Instagram, Facebook, YouTube, your website and Google, with what to do next and a posting plan."}
        actions={
          board.accounts.length ? (
            <>
              {board.active.length > 0 && <RefreshButton scope={at} />}
              <LinkButton href={`/analytics/pages?for=${at}`} variant="secondary">
                <Settings2 size={15} aria-hidden /> Pages
              </LinkButton>
            </>
          ) : undefined
        }
      />

      {q.connect === "done" && (
        <Notice tone="good">Connected. The first numbers arrive within a minute; this page updates on its own.</Notice>
      )}
      {sample && (
        <Notice tone="info" action={viewer.role === "admin" ? <RemoveSample scope={at} /> : undefined}>
          These are example numbers, made up to show how the app looks. Connect real pages to replace them.
        </Notice>
      )}
      {expired.length > 0 && (
        <Notice tone="warn" action={manage ? <LinkButton href={`/analytics/pages?for=${at}`} size="sm" variant="secondary">Connect again</LinkButton> : undefined}>
          {expired[0].error ?? "A connection ended."} The numbers stop updating until it is connected again.
        </Notice>
      )}
      {!expired.length && failing.length > 0 && (
        <Notice tone="warn">
          {KIND[failing[0].kind].name}: {failing[0].sync_error}
        </Notice>
      )}

      {staff && scopes && (board.accounts.length === 0 || board.active.length === 0) && (
        <div className="mb-5">
          <ScopePicker current={at} clients={scopes.clients} tab={tab} days={days} />
        </div>
      )}

      {board.accounts.length === 0 ? (
        <div className="flex flex-col gap-5">
          <section className="frost rounded-[24px] p-6 @min-[48rem]:p-8">
            <h2 className="font-display text-[22px] font-bold tracking-[-0.02em] text-ink">{staff ? (scope.clientId ? `Connect ${scope.name}'s pages` : "Connect the studio's pages") : "Connect your pages"}</h2>
            <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted">Two sign-ins, about a minute each. After that the numbers update every day on their own, and you get:</p>
            <ul className="mt-4 grid gap-3 @min-[56rem]:grid-cols-3">
              {[
                ["Every page in one place", "Followers, views, interactions, website visits and Google searches, with charts and tables."],
                ["What to do next", "Plain tips taken from your own numbers: what to fix, what to try, what to keep."],
                ["A posting plan", "Which days, what time and which format, sent to your calendar in one click."],
              ].map(([title, text]) => (
                <li key={title} className="rounded-[16px] bg-white/[0.045] p-4">
                  <p className="text-[14px] font-semibold text-ink">{title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{text}</p>
                </li>
              ))}
            </ul>
          </section>
          <ConnectCards scope={at} canManage={manage} connections={board.connections} ready={{ meta: configured("meta"), google: configured("google") }} namesKeys={staff && namesTools(brand)} />
          {viewer.role === "admin" && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-dashed border-white/[0.12] px-5 py-4">
              <p className="max-w-xl text-[13px] leading-relaxed text-muted">Want to see the app filled in first? Add example numbers: they are made up, clearly marked, and removed in one click.</p>
              <SampleButton scope={at} />
            </section>
          )}
        </div>
      ) : board.active.length === 0 ? (
        <section className="frost rounded-[24px] p-8 text-center">
          <h2 className="text-[18px] font-semibold text-ink">Choose the pages to follow</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-muted">The sign-in found {board.accounts.length} page{board.accounts.length === 1 ? "" : "s"}, and none is turned on yet.</p>
          <div className="mt-5">
            <LinkButton href={`/analytics/pages?for=${at}`} variant="primary">
              Choose pages
            </LinkButton>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2.5">
            {staff && scopes && <ScopePicker current={at} clients={scopes.clients} tab={tab} days={days} />}
            {/* On a phone the tabs are wider than the window: they scroll sideways. */}
            <div className="max-w-full overflow-x-auto rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <SegmentedNav active={tab} items={tabs.map((t) => ({ key: t.key, label: t.label, href: link({ tab: t.key }) }))} />
            </div>
            <nav aria-label="Period" className="inline-flex rounded-full bg-white/[0.07] p-[3px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]">
              {PERIODS.map((n) => (
                <Link key={n} href={link({ days: String(n) })} aria-current={n === days ? "page" : undefined} className={cx("flex h-[30px] items-center rounded-full px-3.5 text-[13px] font-medium transition-colors", n === days ? "bg-white/[0.16] text-ink shadow-[0_1px_3px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.12)]" : "text-muted hover:text-ink")}>
                  {n} days
                </Link>
              ))}
            </nav>
            <p className="ml-auto text-[12.5px] text-muted">
              {fresh.busy ? "Reading the latest numbers…" : fresh.latest ? <LocalDate value={fresh.latest} preset="short" prefix="Updated " /> : null}
            </p>
          </div>
          {fresh.busy && <AutoRefresh seconds={5} />}
          {tab === "overview" && <Overview ctx={ctx} />}
          {tab === "content" && <Content ctx={ctx} pageId={q.p} />}
          {tab === "audience" && <Audience ctx={ctx} />}
          {tab === "website" && <Website ctx={ctx} />}
          {tab === "plan" && <Plan ctx={ctx} />}
        </>
      )}
    </WindowPage>
  );
}

function Notice({ tone, children, action }: { tone: "good" | "info" | "warn"; children: React.ReactNode; action?: React.ReactNode }) {
  const Icon = tone === "warn" ? TriangleAlert : Info;
  return (
    <div className={cx("mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[16px] px-4 py-3 text-[13px] leading-relaxed", tone === "warn" ? "bg-warning-soft text-ink" : tone === "good" ? "bg-success-soft text-ink" : "bg-info-soft text-ink")}>
      <Icon size={16} aria-hidden className={cx("shrink-0", tone === "warn" ? "text-warning" : tone === "good" ? "text-success" : "text-info")} />
      <p className="min-w-0 flex-1 basis-[260px]">{children}</p>
      {action}
    </div>
  );
}
