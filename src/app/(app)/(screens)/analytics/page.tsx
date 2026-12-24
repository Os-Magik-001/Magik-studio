import { getBrand, requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Eye, Info, Settings2, TriangleAlert } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { appKeys } from "@/lib/analytics/apps";
import { exampleBoard, loadBoard } from "@/lib/analytics/board";
import { canManage, resolveScope, syncSoon } from "@/lib/analytics/connect";
import { freshness, loadScopes } from "@/lib/analytics/data";
import { readingNote } from "@/lib/analytics/http";
import { pagePictures } from "@/lib/analytics/pictures";
import { STALE_MS } from "@/lib/analytics/sync";
import { KIND, PERIODS, isPeriod, scopeParam, type Period } from "@/lib/analytics/types";
import { getT } from "@/lib/i18n-server";
import { LinkButton, PageHeader, cx } from "@/components/ui";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocalDate } from "@/components/local-date";
import { SegmentedNav } from "@/components/segmented";
import { NoStats } from "@/components/analytics/no-stats";
import { WindowPage } from "@/components/desktop/window-page";
import { Audience } from "./audience";
import { ConnectRows } from "./connect-cards";
import { Content } from "./content";
import { ExampleNote } from "./example-note";
import { Overview } from "./overview";
import { Plan } from "./plan";
import { RefreshButton, ScopePicker } from "./tools";
import { TABS, type Ctx, type Tab } from "./view";
import { Website } from "./website";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Analytics", "Statistiques") };
}

// The Analytics app: how a client's pages (or the studio's own) are doing on Instagram,
// Facebook, YouTube, their website and Google, what to do about it, and the week's posting plan.
export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ for?: string; tab?: string; days?: string; p?: string; connect?: string; example?: string }> }) {
  await requireApp("analytics");
  const viewer = await requireRole("admin", "editor", "client");
  const q = await searchParams;
  const t = await getT();
  const staff = viewer.role !== "client";
  const scopes = staff ? await loadScopes() : null;
  // The team lands on the studio's pages, or on the first client that has some.
  const wanted = q.for ?? (scopes && !scopes.studio ? scopes.clients.find((c) => c.pages)?.id : undefined);
  const scope = await resolveScope(viewer, wanted);
  if (!scope) notFound();
  const [own, keys] = await Promise.all([loadBoard(scope, t.lang), appKeys(viewer.agencyId)]);
  // The example lives in the address only: nothing is stored, and a connected page always wins.
  const example = q.example === "1" && viewer.role === "admin" && !own.accounts.length;
  const board = example ? exampleBoard(scope, scope.name ?? (await getBrand()).studio, t.lang) : own;
  const ready = { meta: { on: !!keys.meta, own: !!keys.meta?.own }, google: { on: !!keys.google, own: !!keys.google?.own } };
  const manage = canManage(viewer, scope);
  const at = scopeParam(scope);
  const days: Period = isPeriod(Number(q.days)) ? (Number(q.days) as Period) : 28;

  const kinds = new Set(board.active.map((a) => a.kind));
  const social = [...kinds].some((k) => KIND[k].social);
  const tabs = TABS.filter((x) => (x.key === "website" ? kinds.has("website") || kinds.has("search") : x.key === "overview" ? true : social));
  const tab: Tab = tabs.find((x) => x.key === q.tab)?.key ?? "overview";
  const link = (patch: Record<string, string | undefined>) => {
    const next = { for: at, tab, days: String(days), p: q.p, example: example ? "1" : undefined, ...patch };
    const query = Object.entries(next).filter(([k, v]) => v !== undefined && !(k === "p" && next.tab !== "content" && next.tab !== "overview"));
    return `/analytics?${new URLSearchParams(query as [string, string][])}`;
  };
  const faces = await pagePictures(viewer.agencyId, board.active);
  const ctx: Ctx = { board, days, role: viewer.role, scope: at, canManage: manage, example, page: q.p, faces, link, t };

  // Numbers a few hours old are read again while the person looks at them.
  const fresh = freshness(board.accounts, board.connections);
  if (fresh.stale && !fresh.busy) syncSoon(await siteOrigin(), viewer.agencyId, scope.clientId, STALE_MS);

  const expired = board.connections.filter((c) => c.status === "expired");
  const failing = board.active.filter((a) => a.sync_error);

  return (
    <WindowPage>
      <div className="relative isolate">
      {/* Soft colour for the glass panes to catch. */}
      <div aria-hidden className="lg-aurora" />
      <PageHeader
        title={t("Analytics", "Statistiques")}
        actions={
          own.accounts.length ? (
            <>
              {board.active.length > 0 && <RefreshButton scope={at} />}
              <LinkButton href={`/analytics/pages?for=${at}`} variant="secondary">
                <Settings2 size={15} aria-hidden /> {t("Pages", "Pages")}
              </LinkButton>
            </>
          ) : undefined
        }
      />

      {example && <ExampleNote leave={`/analytics?for=${at}`} />}
      {q.connect === "done" && (
        <Notice tone="good">{t("Connected. Your numbers arrive in about a minute.", "Connecté. Vos chiffres arrivent dans une minute environ.")}</Notice>
      )}
      {expired.length > 0 && (
        <Notice tone="warn" action={manage ? <LinkButton href={`/analytics/pages?for=${at}`} size="sm" variant="secondary">{t("Connect again", "Reconnecter")}</LinkButton> : undefined}>
          {expired[0].provider === "google" ? t("Google must be connected again. The numbers have stopped updating.", "Google doit être reconnecté. Les chiffres ne se mettent plus à jour.") : t("Instagram and Facebook must be connected again. The numbers have stopped updating.", "Instagram et Facebook doivent être reconnectés. Les chiffres ne se mettent plus à jour.")}
        </Notice>
      )}
      {!expired.length && failing.length > 0 && (
        <Notice tone="warn">
          {t(KIND[failing[0].kind].name)}{t(":", " :")} {readingNote(failing[0].sync_error, t.lang)}
        </Notice>
      )}

      {staff && scopes && (board.accounts.length === 0 || board.active.length === 0) && (
        <div className="mb-5">
          <ScopePicker current={at} clients={scopes.clients} tab={tab} days={days} />
        </div>
      )}

      {board.accounts.length === 0 ? (
        <div className="flex max-w-[860px] flex-col gap-4">
          <section className="lg rounded-[28px]">
            <NoStats
              action={
                viewer.role === "admin" ? (
                  <LinkButton href={link({ example: "1" })} variant="secondary">
                    <Eye size={15} aria-hidden /> {t("See an example", "Voir un exemple")}
                  </LinkButton>
                ) : undefined
              }
            >
              {!staff
                ? t("Your pages aren't connected yet.", "Vos pages ne sont pas encore connectées.")
                : scope.clientId
                  ? t(`${scope.name} hasn't connected any pages yet.`, `${scope.name} n'a pas encore connecté ses pages.`)
                  : t("The studio's pages aren't connected yet.", "Les pages du studio ne sont pas encore connectées.")}
            </NoStats>
          </section>
          <ConnectRows scope={at} canManage={manage} isManager={viewer.role === "admin"} connections={board.connections} ready={ready} />
        </div>
      ) : board.active.length === 0 ? (
        <section className="lg rounded-[24px] p-8 text-center">
          <h2 className="text-[18px] font-semibold text-ink">{t("Choose your pages", "Choisissez vos pages")}</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] text-muted">{t(`${board.accounts.length} found. Tick the ones to follow.`, `${board.accounts.length} ${board.accounts.length <= 1 ? "trouvée" : "trouvées"}. Cochez celles à suivre.`)}</p>
          <div className="mt-5">
            <LinkButton href={`/analytics/pages?for=${at}`} variant="primary">
              {t("Choose pages", "Choisir les pages")}
            </LinkButton>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2.5">
            {staff && scopes && <ScopePicker current={at} clients={scopes.clients} tab={tab} days={days} />}
            {/* On a phone the tabs are wider than the window: they scroll sideways. */}
            <div className="max-w-full overflow-x-auto rounded-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_a]:whitespace-nowrap">
              <SegmentedNav active={tab} items={tabs.map((x) => ({ key: x.key, label: t(x.label), href: link({ tab: x.key }) }))} />
            </div>
            <nav aria-label={t("Period", "Période")} className="lg-row inline-flex rounded-full p-[3px]">
              {PERIODS.map((n) => (
                <Link key={n} href={link({ days: String(n) })} aria-current={n === days ? "page" : undefined} className={cx("flex h-[30px] items-center rounded-full px-3.5 text-[13px] font-medium transition-colors", n === days ? "bg-white/[0.17] text-ink shadow-[0_2px_8px_-2px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.22),inset_0_0_0_0.5px_rgba(255,255,255,0.18)]" : "text-muted hover:text-ink")}>
                  {t(`${n} days`, `${n} jours`)}
                </Link>
              ))}
            </nav>
            <p className="ml-auto text-[12.5px] text-muted">
              {example ? null : fresh.busy ? t("Updating…", "Mise à jour…") : fresh.latest ? <LocalDate value={fresh.latest} preset="short" prefix={t("Updated ", "Mis à jour ")} /> : null}
            </p>
          </div>
          {fresh.busy && <AutoRefresh seconds={5} />}
          {tab === "overview" && <Overview ctx={ctx} />}
          {tab === "content" && <Content ctx={ctx} />}
          {tab === "audience" && <Audience ctx={ctx} />}
          {tab === "website" && <Website ctx={ctx} />}
          {tab === "plan" && <Plan ctx={ctx} />}
        </>
      )}
      </div>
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
