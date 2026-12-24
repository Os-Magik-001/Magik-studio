import type { ReactNode } from "react";
import { cx } from "@/components/ui";
import { IconChip } from "@/components/analytics/figures";
import type { Tone } from "@/lib/analytics/tones";

// A pane of the CRM: its name in large type, a line about it, and what it holds. `flush`: the
// content brings its own margins.
export function Pane({ id, title, note, icon, tone, flush, className, children }: { id?: string; title: ReactNode; note?: ReactNode; icon?: ReactNode; tone?: Tone; flush?: boolean; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={cx("lg min-w-0 scroll-mt-4 rounded-[30px]", className)}>
      <header className="flex items-center gap-3.5 px-5.5 pt-5">
        {icon && <IconChip icon={icon} tone={tone} size={38} />}
        <div className="min-w-0">
          <h2 className="crm-h2">{title}</h2>
          {note && <p className="text-[15px] text-muted">{note}</p>}
        </div>
      </header>
      <div className={flush ? "pt-2.5 pb-1" : "px-5.5 pt-4 pb-5.5"}>{children}</div>
    </section>
  );
}
