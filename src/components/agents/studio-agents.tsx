import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, MessageCircleMore, PenTool } from "lucide-react";
import { IconChip } from "@/components/analytics/figures";
import { cx } from "@/components/ui";
import type { Viewer } from "@/lib/auth";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { readLogo } from "@/lib/logo";
import { agencyDb } from "@/lib/supabase/agency";

// The agents that work outside the videos: the one that texts new leads, and the one that draws a
// logo for a client without one.
export async function StudioAgents({ viewer, client }: { viewer: Viewer; client: { id: string; name: string } }) {
  const [t, brand, db, logo] = await Promise.all([getT(), getBrand(), agencyDb(), readLogo(client.id, client.name)]);
  const texts = viewer.role === "admin" && !brand.hiddenApps.includes("crm");
  const [{ data: agent }, { count }, { data: kit }] = await Promise.all([
    db.from("text_agents").select("active").maybeSingle(),
    db.from("text_agent_leads").select("lead_id", { count: "exact", head: true }).eq("status", "on"),
    db.from("brand_kits").select("logo_path, logo_source").eq("client_id", client.id).maybeSingle(),
  ]);
  const on = !!agent?.active;
  const logoSays = logo.asked
    ? t("Asked of your designers", "Demandé à vos designers")
    : logo.status === "working"
      ? t("Drawing", "Dessine")
      : kit?.logo_path
        ? kit.logo_source === "created"
          ? t("Drew their logo", "A dessiné son logo")
          : t("They have a logo", "Le client a son logo")
        : logo.status === "done"
          ? t("Waiting for their answer", "Attend sa réponse")
          : t("When they describe an idea", "Quand le client décrit son idée");
  return (
    <ul className="mb-4 grid gap-3 @min-[46rem]:grid-cols-2">
      {texts && (
        <Tile
          href="/crm/agent"
          icon={<MessageCircleMore />}
          tone="green"
          live={on}
          name={t("Text agent", "Agent de textos")}
          says={on ? (count ? t(`Following ${count} ${count === 1 ? "lead" : "leads"}`, `Suit ${count} ${count === 1 ? "lead" : "leads"}`) : t("Waiting for a new lead", "Attend un nouveau lead")) : t("Off", "Désactivé")}
        />
      )}
      <Tile href={`/clients/${client.id}`} icon={<PenTool />} tone="violet" live={logo.status === "working"} name={t("Logo agent", "Agent logo")} says={logoSays} />
    </ul>
  );
}

function Tile({ href, icon, tone, live, name, says }: { href: string; icon: ReactNode; tone: string; live: boolean; name: string; says: string }) {
  return (
    <li>
      <Link href={href} className="lg flex items-center gap-4 rounded-[24px] px-4 py-3.5">
        <IconChip icon={icon} tone={tone} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-semibold text-ink">{name}</span>
          <span className="flex items-center gap-2 text-[15px] text-ink-2">
            <span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", live ? "bg-success" : "bg-white/25")} />
            <span className="truncate">{says}</span>
          </span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}
