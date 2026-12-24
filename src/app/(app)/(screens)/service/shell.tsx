import Link from "next/link";
import type { ReactNode } from "react";
import { Clapperboard, History, Phone, UsersRound } from "lucide-react";
import { GuideVideo } from "@/components/service/guide-video";
import { cx } from "@/components/ui";
import { getViewer } from "@/lib/auth";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { FOLLOW } from "@/lib/service/follow-data";

// The team's side of the client service, laid out like the CRM: large type and one bar of glass.
const TABS = [
  { key: "call", href: "/service", label: l("Call", "Appeler"), icon: <Phone aria-hidden /> },
  { key: "clients", href: "/service/clients", label: l("Clients", "Clients"), icon: <UsersRound aria-hidden /> },
  { key: "videos", href: "/service/videos", label: l("Videos", "Vidéos"), icon: <Clapperboard aria-hidden /> },
  { key: "history", href: "/service/history", label: l("History", "Historique"), icon: <History aria-hidden /> },
] as const;

export async function ServiceShell({ active, waiting = 0, fill, children }: { active: (typeof TABS)[number]["key"]; waiting?: number; fill?: boolean; children: ReactNode }) {
  const [t, viewer] = await Promise.all([getT(), getViewer()]);
  // The sellers don't follow the videos.
  const tabs = TABS.filter((x) => x.key !== "videos" || FOLLOW.includes(viewer.role));
  return (
    <div className="crm" data-fill={fill || undefined}>
      <div aria-hidden className="crm-light" />
      <header className="crm-head">
        <div className="flex flex-row! items-center! gap-3.5">
          <h1 className="crm-title">{active === "call" ? t("Client service", "Service client") : active === "videos" ? t("Videos and scripts", "Vidéos et scripts") : t(TABS.find((x) => x.key === active)!.label)}</h1>
          {/* It explains the calls. */}
          {active === "call" && <GuideVideo />}
        </div>
      </header>
      <nav className={cx("crm-tabs", tabs.length === 4 ? "is-four" : "is-three")} aria-label={t("Client service", "Service client")}>
        {tabs.map((x) => (
          <Link key={x.key} href={x.href} aria-current={x.key === active ? "page" : undefined} className={cx("crm-tab", x.key === active && "is-on")}>
            <span className="relative">
              {x.icon}
              {x.key === "call" && waiting > 0 && active !== "call" && (
                <span className="crm-badge" aria-label={t(`${waiting} waiting`, `${waiting} en attente`)}>
                  {waiting}
                </span>
              )}
            </span>
            <span>{t(x.label)}</span>
          </Link>
        ))}
      </nav>
      <div className="crm-body">{children}</div>
    </div>
  );
}
