"use client";

import Link from "next/link";
import { Bell, Brush, Building2, Network, CalendarDays, FileText, Gift, Heart, Info, Lock, Palette, UserRound } from "lucide-react";
import type { Role } from "@/lib/auth";
import { l, type L } from "@/lib/i18n";
import { cx } from "@/components/ui";
import { ProductName } from "@/components/brand";
import { useT } from "@/components/i18n";

// Settings' sidebar, in the person's language (a client component: the shell around it is
// shared by server pages and client forms).

export type SettingsSection = "general" | "appearance" | "notifications" | "calendar" | "inspiration" | "security" | "documents" | "referrals" | "studio" | "branding" | "agencies" | "about";

const SECTIONS: { key: SettingsSection; label: L; href: string; icon: typeof Bell; tint: string; roles?: Role[]; platform?: boolean }[] = [
  { key: "general", label: l("General", "Général"), href: "/account", icon: UserRound, tint: "#0a84ff" },
  { key: "appearance", label: l("Appearance", "Apparence"), href: "/account/appearance", icon: Palette, tint: "#bf5af2" },
  { key: "notifications", label: l("Notifications", "Notifications"), href: "/account/notifications", icon: Bell, tint: "#ff453a" },
  { key: "calendar", label: l("Calendar", "Calendrier"), href: "/account/calendar", icon: CalendarDays, tint: "#ff9f0a" },
  { key: "inspiration", label: l("Inspiration", "Inspiration"), href: "/account/inspiration", icon: Heart, tint: "#ff2d55", roles: ["client"] },
  { key: "security", label: l("Password & security", "Mot de passe et sécurité"), href: "/account/security", icon: Lock, tint: "#8e8e93" },
  { key: "documents", label: l("Documents", "Documents"), href: "/account/documents", icon: FileText, tint: "#64d2ff", roles: ["client"] },
  { key: "referrals", label: l("Referrals & credits", "Parrainage et crédits"), href: "/referrals", icon: Gift, tint: "#d9a60c" },
  { key: "studio", label: l("Studio", "Studio"), href: "/account/studio", icon: Building2, tint: "#30d158", roles: ["admin"] },
  { key: "branding", label: l("Branding", "Image de marque"), href: "/account/branding", icon: Brush, tint: "#ff375f", roles: ["admin"] },
  { key: "agencies", label: l("Agencies", "Agences"), href: "/account/agencies", icon: Network, tint: "#5e5ce6", platform: true },
  { key: "about", label: l("About", "À propos de"), href: "/account/about", icon: Info, tint: "#636366" },
];

export function SettingsNav({ role, platform, active }: { role: Role; platform?: boolean; active: SettingsSection }) {
  const t = useT();
  const sections = SECTIONS.filter((s) => (s.platform ? !!platform : !s.roles || s.roles.includes(role)));
  return (
    <nav aria-label={t("Settings", "Réglages")} className="flex gap-1 overflow-x-auto p-3 @min-[48rem]:sticky @min-[48rem]:top-0 @min-[48rem]:flex-col @min-[48rem]:overflow-visible @min-[48rem]:p-3">
      {sections.map((s) => {
        const on = s.key === active;
        return (
          <Link
            key={s.key}
            href={s.href}
            aria-current={on ? "page" : undefined}
            className={cx(
              "flex shrink-0 items-center gap-2.5 rounded-[10px] px-2.5 py-[7px] text-[13.5px] transition-colors",
              on ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-white/[0.07] hover:text-ink",
            )}
          >
            <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[6px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]" style={{ background: s.tint }}>
              <s.icon size={13} strokeWidth={2.2} aria-hidden />
            </span>
            <span className={cx("whitespace-nowrap", on && "font-semibold")}>
              {t(s.label)}
              {s.key === "about" && (
                <>
                  {" "}
                  <ProductName />
                </>
              )}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
