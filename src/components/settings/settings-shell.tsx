import type { ReactNode } from "react";
import type { Role } from "@/lib/auth";
import { cx } from "@/components/ui";
import { SettingsNav, type SettingsSection } from "@/components/settings/settings-nav";

// Settings, like macOS System Settings: the sections in a sidebar, the chosen one on the right.
// The pages pass their title and description already in the person's language.

export type { SettingsSection };

export function SettingsShell({
  role,
  platform,
  active,
  title,
  description,
  children,
}: {
  role: Role;
  // The platform's owner also gets Agencies.
  platform?: boolean;
  active: SettingsSection;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="win-bleed flex min-h-full flex-col @min-[48rem]:flex-row">
      <aside className="settings-side shrink-0 border-white/[0.07] @min-[48rem]:w-[236px] @min-[48rem]:border-r">
        <SettingsNav role={role} platform={platform} active={active} />
      </aside>
      <div className="min-w-0 flex-1 px-5 pt-6 pb-10 @min-[40rem]:px-9 @min-[40rem]:pt-7">
        <header className="mb-6">
          <h1 className="font-display text-[26px] leading-[1.15] font-bold tracking-[-0.02em] text-ink">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-[13.5px] text-muted">{description}</p>}
        </header>
        <div className="flex max-w-[760px] flex-col gap-5">{children}</div>
      </div>
    </div>
  );
}

// A group of settings, the way System Settings boxes them.
export function SettingsGroup({ title, description, children, className }: { title?: string; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      {title && <h2 className="mb-1.5 px-1 text-[13px] font-semibold text-ink-2">{title}</h2>}
      <div className="frost divide-y divide-white/[0.07] overflow-hidden rounded-[14px]">{children}</div>
      {description && <p className="mt-1.5 px-1 text-[12.5px] text-muted">{description}</p>}
    </section>
  );
}

// One row: a label (and a hint) on the left, its control on the right.
export function SettingsRow({ label, hint, children, stack }: { label: ReactNode; hint?: ReactNode; children?: ReactNode; stack?: boolean }) {
  return (
    <div className={cx("flex gap-4 px-4 py-3", stack ? "flex-col" : "flex-wrap items-center justify-between")}>
      <div className="min-w-0">
        <div className="text-[13.5px] text-ink">{label}</div>
        {hint && <div className="mt-0.5 text-[12.5px] text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  );
}
