import Link from "next/link";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { LinkButton, PageHeader, cx } from "@/components/ui";

const TABS = [
  { key: "today", href: "/crm", label: "Today" },
  { key: "pipeline", href: "/crm/pipeline", label: "Pipeline" },
  { key: "contacts", href: "/crm/contacts", label: "Contacts" },
  { key: "calls", href: "/crm/calls", label: "Calls" },
  { key: "booking", href: "/crm/booking", label: "My calendar" },
] as const;
export type CrmTab = (typeof TABS)[number]["key"];

// The top of every CRM screen: its name, the way to add a contact, and the tabs.
export function CrmShell({ active, children }: { active: CrmTab; children: ReactNode }) {
  return (
    <>
      <PageHeader
        title="CRM"
        description="Who to call, where each deal stands, and your own booking calendar."
        actions={
          <LinkButton href="/crm/contacts/new" variant="primary">
            <Plus size={16} aria-hidden /> Add contact
          </LinkButton>
        }
      />
      <div className="-mx-1 mb-6 overflow-x-auto px-1 pb-1">
        <nav className="inline-flex rounded-full bg-white/[0.07] p-[3px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]" aria-label="CRM">
          {TABS.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={tab.key === active ? "page" : undefined}
              className={cx("flex h-[30px] items-center rounded-full px-4 text-[13px] font-medium whitespace-nowrap transition-colors", tab.key === active ? "bg-white/[0.16] text-ink shadow-[0_1px_3px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.12)]" : "text-muted hover:text-ink")}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
      {children}
    </>
  );
}
