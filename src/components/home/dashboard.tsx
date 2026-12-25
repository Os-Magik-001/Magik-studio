import { Suspense } from "react";
import { Clapperboard } from "lucide-react";
import { displayName, type Role, type Viewer } from "@/lib/auth";
import { MAGIK } from "@/lib/brand";
import { getAgency, getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l, type L } from "@/lib/i18n";
import { homeData } from "@/lib/home";
import { clientPipelines } from "@/lib/home-pipelines";
import { socialHome } from "@/lib/home-social";
import { leadsHome } from "@/lib/crm/client-leads";
import { clientFaces } from "@/lib/client-pictures";
import { clientService, loadDesk } from "@/lib/service/data";
import { loadFollow } from "@/lib/service/follow-data";
import { ensureWebsiteNotice } from "@/lib/website";
import { cx } from "@/components/ui";
import { FranchisesPanel, MyFranchisePanel } from "@/components/home/franchises";
import { Greeting } from "@/components/home/greeting";
import { PipelinesPanel } from "@/components/home/pipelines";
import { LeadsPanel } from "@/components/home/leads";
import { ReportPanel } from "@/components/home/report";
import { AskPanel, FollowPanel, ServicePanel } from "@/components/home/service";
import { SocialPanel } from "@/components/home/social";
import { HiddenWidgets, Widget } from "@/components/home/widget";
import {
  ActivityPanel,
  ClientBrandPanel,
  ClientDocumentsPanel,
  InvoicesPanel,
  OnboardingPanel,
  OverviewPanel,
  Panel,
  ProductionPanel,
  TodayPanel,
  VideoList,
} from "@/components/home/panels";

const LINE: Record<Role, [L, L]> = {
  admin: [l("Your entire business.", "Toute votre entreprise."), l("One command center.", "Un seul centre de commande.")],
  editor: [l("Every edit, every client.", "Chaque montage, chaque client."), l("One place.", "Un seul endroit.")],
  seller: [l("Every client, from the first call", "Chaque client, du premier appel"), l("to their first video.", "à sa première vidéo.")],
  support: [l("Every client, well looked after.", "Chaque client, bien entouré."), l("One call at a time.", "Un appel à la fois.")],
  videographer: [l("Your shoots and your footage.", "Vos tournages et vos images."), l("One place.", "Un seul endroit.")],
  client: [l("Your videos, your brand.", "Vos vidéos, votre marque."), l("All in one place.", "Tout au même endroit.")],
};

const NAMES: Record<string, L> = {
  today: l("Today", "Aujourd'hui"),
  social: l("Instagram & Facebook", "Instagram et Facebook"),
  leads: l("Leads", "Leads"),
  report: l("Monthly report", "Rapport du mois"),
  service: l("Client service", "Service client"),
  follow: l("Videos and scripts", "Vidéos et scripts"),
  franchises: l("Franchises", "Franchises"),
  franchise: l("My franchise", "Ma franchise"),
  overview: l("Studio overview", "Aperçu du studio"),
  pipelines: l("Each client's pipeline", "Production par client"),
  production: l("Production", "Production"),
  onboarding: l("Onboarding", "Accueil client"),
  invoices: l("Invoices", "Factures"),
  activity: l("Recent activity", "Activité récente"),
  videos: l("Your videos", "Vos vidéos"),
  brand: l("Your brand", "Votre marque"),
  documents: l("Documents", "Documents"),
};

// Home, the desktop under the windows: the greeting and the day on top, then the panels that
// matter for the role, each opening its app.
export async function HomeDashboard({ viewer }: { viewer: Viewer }) {
  const role = viewer.role;
  const [data, brand, agency, t, own] = await Promise.all([
    homeData(viewer),
    getBrand(),
    getAgency(),
    getT(),
    // A client's desktop has their leads only when one of their Pages brings some.
    role === "client" ? leadsHome(viewer) : null,
    ensureWebsiteNotice(viewer),
  ]);
  const shows = (app: string) => !brand.hiddenApps.includes(app);
  const report = {
    id: "report",
    node: (
      <Suspense fallback={<Loading id="report" title={t(NAMES.report)} />}>
        <ReportPanel viewer={viewer} />
      </Suspense>
    ),
  };
  const service = (wide?: boolean) => ({
    id: "service",
    wide,
    node: (
      <Suspense fallback={<Loading id="service" title={t(NAMES.service)} />}>
        <Service viewer={viewer} />
      </Suspense>
    ),
  });
  // The line signed under the greeting. "Magic" is Magik's own pun: another studio's clients
  // get a plain one.
  const signature = role !== "client" ? l("Make it happen.", "Passons à l'action.") : brand.slug === MAGIK.slug || brand.under ? l("Let's make magic.", "Faisons de la magie.") : l("Let's make it happen.", "Passons à l'action.");

  const panels: { id: string; wide?: boolean; tall?: boolean; node: React.ReactNode }[] = [];
  if (data.client) {
    panels.push(
      {
        id: "videos",
        node: (
          <Panel id="videos" href="/review" title={data.client.toReview ? t(`Your videos · ${data.client.toReview} to review`, `Vos vidéos · ${data.client.toReview} à réviser`) : t("Your videos", "Vos vidéos")} icon={<Clapperboard size={16} className="text-accent" aria-hidden />}>
            <VideoList rows={data.client.videos} empty={t("Your first videos are on their way.", "Vos premières vidéos s'en viennent.")} />
          </Panel>
        ),
      },
      ...(shows("report") ? [report] : []),
      ...(own ? [{ id: "leads", node: <LeadsPanel data={own} /> }] : []),
      ...(shows("service") ? [service()] : []),
      { id: "brand", node: <ClientBrandPanel logo={data.client.logo} colors={data.client.colors} fonts={data.client.fonts} /> },
      { id: "documents", node: <ClientDocumentsPanel invoice={data.client.invoice} contract={data.client.contract} card={data.client.card} /> },
    );
  } else {
    // The managers' desktop: every client's pages with the month's report beside them, then the
    // leads, the calls and each client's pipeline, around the studio's own numbers.
    // A franchise being set up starts with its own next step.
    const mine = role === "admin" && (agency.franchise === "setup" || agency.franchise === "active") && {
      id: "franchise",
      tall: true,
      node: (
        <Suspense fallback={<Loading id="franchise" title={t(NAMES.franchise)} />}>
          <MyFranchisePanel agencyId={agency.id} />
        </Suspense>
      ),
    };
    if (mine && agency.franchise === "setup") panels.push(mine);
    if (role === "admin" && shows("analytics"))
      panels.push({
        id: "social",
        wide: true,
        tall: true,
        node: (
          <Suspense fallback={<Loading id="social" title={t(NAMES.social)} />}>
            <Social viewer={viewer} />
          </Suspense>
        ),
      });
    if (role === "admin" && shows("report")) panels.push({ ...report, tall: true });
    if (role === "support" && shows("service"))
      panels.push(
        { ...service(), tall: true },
        {
          id: "follow",
          tall: true,
          node: (
            <Suspense fallback={<Loading id="follow" title={t(NAMES.follow)} />}>
              <Follow viewer={viewer} />
            </Suspense>
          ),
        },
      );
    if (data.overview) panels.push({ tall: role === "admin" || role === "seller", id: "overview", node: <OverviewPanel data={data.overview} href={role === "seller" ? "/onboarding" : "/pipeline"} /> });
    if (mine && agency.franchise === "active") panels.push(mine);
    if (viewer.platformAdmin)
      panels.push({
        id: "franchises",
        tall: true,
        node: (
          <Suspense fallback={<Loading id="franchises" title={t(NAMES.franchises)} />}>
            <FranchisesPanel />
          </Suspense>
        ),
      });
    // The leads with where each one stands.
    if ((role === "admin" || role === "seller") && shows("crm"))
      panels.push({
        id: "leads",
        wide: true,
        tall: true,
        node: (
          <Suspense fallback={<Loading id="leads" title={t(NAMES.leads)} />}>
            <Leads viewer={viewer} />
          </Suspense>
        ),
      });
    // The clients to call, with the new ones beside them.
    const calls = role !== "videographer" && role !== "support" && shows("service") ? service(role === "admin") : null;
    const welcome = data.onboarding && shows("onboarding") && { id: "onboarding", tall: role === "support", node: <OnboardingPanel rows={data.onboarding.rows} open={data.onboarding.open} waiting={data.onboarding.waiting} /> };
    if (role === "admin" && calls) panels.push(calls, ...(welcome ? [welcome] : []));
    if (role === "admin")
      panels.push({
        id: "pipelines",
        wide: true,
        node: (
          <Suspense fallback={<Loading id="pipelines" title={t(NAMES.pipelines)} />}>
            <Pipelines />
          </Suspense>
        ),
      });
    else if (data.production && role !== "seller" && role !== "support")
      panels.push({ id: "production", node: <ProductionPanel rows={data.production.rows} deadlines={data.production.deadlines} href={role === "videographer" ? "/shoots" : "/pipeline"} /> });
    if (role !== "admin" && calls) panels.push(calls);
    if (welcome && !(role === "admin" && calls)) panels.push(welcome);
    if (role === "seller" && data.invoices) panels.push({ id: "invoices", node: <InvoicesPanel rows={data.invoices.rows} outstanding={data.invoices.outstanding} currency={data.invoices.currency} /> });
    if (panels.length < 3 || (role === "admin" && calls)) panels.push({ id: "activity", node: <ActivityPanel rows={data.activity} /> });
  }

  return (
    <div className="home relative z-0 mx-auto w-full max-w-[1680px] px-4 pt-[68px] pb-[150px] sm:px-8 lg:px-10">
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <Greeting name={displayName(viewer)} line={LINE[role]} signature={signature} />
        <Widget id="today" className="animate-rise-in [animation-delay:80ms] lg:h-[300px]">
          <TodayPanel items={data.today} href="/calendar" />
        </Widget>
      </div>
      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 xl:grid-cols-3">
        {panels.map((p, i) => (
          <Widget key={p.id} id={p.id} className={cx("animate-rise-in [&>section]:h-full", p.wide && "md:col-span-2", p.tall ? "xl:h-[580px]" : "xl:h-[max(420px,calc(100dvh-520px))]")} style={{ animationDelay: `${140 + i * 70}ms` }}>
            {p.node}
          </Widget>
        ))}
      </div>
      <HiddenWidgets names={NAMES} />
    </div>
  );
}

async function Social({ viewer }: { viewer: Viewer }) {
  return <SocialPanel data={await socialHome(viewer)} />;
}

async function Leads({ viewer }: { viewer: Viewer }) {
  const data = await leadsHome(viewer);
  return data && <LeadsPanel data={data} />;
}

// The clock, read once per request.
const nowMs = () => Date.now();

async function Service({ viewer }: { viewer: Viewer }) {
  if (viewer.role === "client") return viewer.clientId ? <AskPanel data={await clientService(viewer.clientId, viewer.agencyId)} /> : null;
  const desk = await loadDesk(viewer, nowMs());
  return <ServicePanel rows={desk.clients.filter((c) => c.why).slice(0, 8).map((c) => ({ id: c.id, name: c.name, face: c.face, why: c.why!, late: c.late, topic: c.topic }))} waiting={desk.now} planned={desk.planned} hello={desk.hello} guide={viewer.role === "support"} />;
}

async function Follow({ viewer }: { viewer: Viewer }) {
  const [all, faces] = await Promise.all([loadFollow(viewer), clientFaces()]);
  const of = (who: string) => all.filter((v) => v.who === who).length;
  return <FollowPanel rows={all.filter((v) => v.who !== "done").slice(0, 7).map((v) => ({ id: v.id, title: v.title, client: v.client, face: faces.get(v.client.id) ?? null, stage: v.stage, say: v.say, since: v.since }))} waiting={of("client")} open={of("studio")} delivered={of("done")} />;
}

async function Pipelines() {
  return <PipelinesPanel rows={await clientPipelines()} />;
}

// A panel whose numbers are on their way.
function Loading({ id, title }: { id: string; title: string }) {
  return (
    <Panel id={id} title={title} className="h-full">
      <div aria-hidden className="flex animate-pulse flex-col gap-3 p-4">
        <div className="flex gap-3">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="h-[56px] w-[56px] rounded-full bg-white/[0.07]" />
          ))}
        </div>
        <span className="h-[96px] rounded-[18px] bg-white/[0.05]" />
        <span className="h-[180px] rounded-[18px] bg-white/[0.04]" />
      </div>
    </Panel>
  );
}
