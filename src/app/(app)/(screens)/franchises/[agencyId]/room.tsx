"use client";

import { useState, type ReactNode } from "react";
import { Banknote, LayoutGrid, SlidersHorizontal, UsersRound } from "lucide-react";
import { useT } from "@/components/i18n";
import { cx } from "@/components/ui";
import { l } from "@/lib/i18n";

// A running franchise, in four places of one bar of glass.
const TABS = [
  { key: "home", label: l("Overview", "Aperçu"), icon: <LayoutGrid aria-hidden /> },
  { key: "clients", label: l("Clients", "Clients"), icon: <UsersRound aria-hidden /> },
  { key: "money", label: l("Statements", "Relevés"), icon: <Banknote aria-hidden /> },
  { key: "settings", label: l("Settings", "Réglages"), icon: <SlidersHorizontal aria-hidden /> },
] as const;

export function FranchiseRoom({ first = "home", waiting, ...pages }: { first?: (typeof TABS)[number]["key"]; waiting: number } & Record<(typeof TABS)[number]["key"], ReactNode>) {
  const t = useT();
  const [at, setAt] = useState(first);
  return (
    <>
      <nav className="crm-tabs is-four" aria-label={t("Franchise", "Franchise")}>
        {TABS.map((x) => (
          <button key={x.key} type="button" onClick={() => setAt(x.key)} aria-current={x.key === at ? "page" : undefined} className={cx("crm-tab", x.key === at && "is-on")}>
            <span className="relative">
              {x.icon}
              {x.key === "money" && waiting > 0 && at !== "money" && (
                <span className="crm-badge" aria-label={t(`${waiting} to check`, `${waiting} à vérifier`)}>
                  {waiting}
                </span>
              )}
            </span>
            <span>{t(x.label)}</span>
          </button>
        ))}
      </nav>
      <div className="crm-body">{pages[at]}</div>
    </>
  );
}
