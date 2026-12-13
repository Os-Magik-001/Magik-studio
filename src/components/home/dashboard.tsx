import { Clapperboard } from "lucide-react";
import { displayName, type Role, type Viewer } from "@/lib/auth";
import { MAGIK } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l, type L } from "@/lib/i18n";
import { homeData } from "@/lib/home";
import { ensureWebsiteNotice } from "@/lib/website";
import { Greeting } from "@/components/home/greeting";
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
  videographer: [l("Your shoots and your footage.", "Vos tournages et vos images."), l("One place.", "Un seul endroit.")],
  client: [l("Your videos, your brand.", "Vos vidéos, votre marque."), l("All in one place.", "Tout au même endroit.")],
};

const NAMES: Record<string, L> = {
  today: l("Today", "Aujourd'hui"),
  overview: l("Studio overview", "Aperçu du studio"),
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
  const [data, brand, t] = await Promise.all([homeData(viewer), getBrand(), getT(), ensureWebsiteNotice(viewer)]);
  const role = viewer.role;
  // The line signed under the greeting. "Magic" is Magik's own pun: another studio's clients
  // get a plain one.
  const signature = role !== "client" ? l("Make it happen.", "Passons à l'action.") : brand.slug === MAGIK.slug ? l("Let's make magic.", "Faisons de la magie.") : l("Let's make it happen.", "Passons à l'action.");

  const panels: { id: string; node: React.ReactNode }[] = [];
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
      { id: "brand", node: <ClientBrandPanel logo={data.client.logo} colors={data.client.colors} fonts={data.client.fonts} /> },
      { id: "documents", node: <ClientDocumentsPanel invoice={data.client.invoice} contract={data.client.contract} /> },
    );
  } else {
    if (data.overview) panels.push({ id: "overview", node: <OverviewPanel data={data.overview} href={role === "seller" ? "/onboarding" : "/pipeline"} /> });
    if (data.production && role !== "seller")
      panels.push({ id: "production", node: <ProductionPanel rows={data.production.rows} deadlines={data.production.deadlines} href={role === "videographer" ? "/shoots" : "/pipeline"} /> });
    if (data.onboarding) panels.push({ id: "onboarding", node: <OnboardingPanel rows={data.onboarding.rows} open={data.onboarding.open} waiting={data.onboarding.waiting} /> });
    if (role === "seller" && data.invoices) panels.push({ id: "invoices", node: <InvoicesPanel rows={data.invoices.rows} outstanding={data.invoices.outstanding} currency={data.invoices.currency} /> });
    if (panels.length < 3) panels.push({ id: "activity", node: <ActivityPanel rows={data.activity} /> });
  }

  return (
    <div className="home relative z-0 mx-auto w-full max-w-[1680px] px-4 pt-[68px] pb-[150px] sm:px-8 lg:px-10">
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_380px]">
        <Greeting name={displayName(viewer)} line={LINE[role]} signature={signature} />
        <Widget id="today" className="animate-rise-in [animation-delay:80ms] lg:h-[300px]">
          <TodayPanel items={data.today} href="/calendar" />
        </Widget>
      </div>
      <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {panels.map((p, i) => (
          <Widget key={p.id} id={p.id} className="animate-rise-in xl:h-[max(400px,calc(100dvh-520px))] [&>section]:h-full" style={{ animationDelay: `${140 + i * 70}ms` }}>
            {p.node}
          </Widget>
        ))}
      </div>
      <HiddenWidgets names={NAMES} />
    </div>
  );
}
