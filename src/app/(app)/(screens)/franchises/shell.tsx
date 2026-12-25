import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { l, type L } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";

// The franchise screens, laid out like the CRM: large type on panes of glass. `children` sits
// right under the shell, so a page can bring its own bar (.crm-tabs) with its body (.crm-body).
export async function FranchiseShell({ title, back, lead, badge, action, children }: { title: ReactNode; back?: { href: string; label: L }; lead?: ReactNode; badge?: ReactNode; action?: ReactNode; children: ReactNode }) {
  const t = await getT();
  return (
    <div className="crm" data-big>
      <div aria-hidden className="crm-light" />
      <header className="crm-head">
        <div className="min-w-0">
          {back && (
            <Link href={back.href} className="crm-back">
              <ChevronLeft size={21} strokeWidth={2.4} aria-hidden /> {t(back.label)}
            </Link>
          )}
          <div className="flex max-w-full min-w-0 items-center gap-3.5">
            {lead}
            <h1 className="crm-title min-w-0">{title}</h1>
            {badge}
          </div>
        </div>
        {action}
      </header>
      {children}
    </div>
  );
}

export const ALL_FRANCHISES = { href: "/franchises", label: l("Franchises", "Franchises") };
