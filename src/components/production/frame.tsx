import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, ChevronRight, CircleAlert } from "lucide-react";
import Link from "next/link";
import { DoneMark } from "@/components/production/scenes";
import { buttonClass, cx } from "@/components/ui";
import type { StepState } from "@/lib/production-steps";
import { TONE } from "@/lib/analytics/tones";

// How a production page is laid out: one big sentence, one line, one button, the picture beside
// it, and under them who does what. No hooks: used on the server and inside the forms.

// Where the page stands: "Step 2 of 5" and its state, already in the person's language.
export type Head = { step: string; state: StepState; label: string };

export type Who = "you" | "agents" | "client" | "crew" | "editor";
const WHO: Record<Who, string> = { you: "var(--accent)", agents: TONE.violet, client: TONE.blue, crew: TONE.pink, editor: TONE.aqua };
// `icon`: already drawn, so the list can go from the server to a form.
export type How = { icon: ReactNode; text: string; who: Who; name: string }[];

export const ctaClass = (variant: "primary" | "secondary" = "primary") => cx(buttonClass(variant), "prod-cta");

export function CtaLink({ href, variant, children }: { href: string; variant?: "primary" | "secondary"; children: ReactNode }) {
  return (
    <Link href={href} className={ctaClass(variant)}>
      {children} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
    </Link>
  );
}

// A quiet second choice under the button.
export const quietClass = "inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-ink-2 hover:bg-white/[0.07] hover:text-ink";

function Kicker({ head }: { head: Head }) {
  return (
    <div className="flex items-center gap-2.5 text-[15px] font-medium text-ink-2">
      {head.state === "done" && <DoneMark />}
      {head.step}
      {head.state !== "current" && head.state !== "done" && (
        <span className={cx("rounded-full px-2.5 py-0.5 text-[13px] font-semibold", head.state === "failed" ? "bg-danger-soft text-danger" : head.state === "todo" ? "bg-white/8 text-muted" : "bg-accent-soft text-accent")}>{head.label}</span>
      )}
    </div>
  );
}

// The work under way: what the agents are doing at this moment.
export function Progress({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="lg inline-flex max-w-full items-center gap-3 rounded-full py-3 pr-6 pl-4 text-[16px] font-medium text-ink">
      <span aria-hidden className="relative flex h-3 w-3 shrink-0">
        <span className="absolute inset-0 animate-ping rounded-full bg-accent/60" />
        <span className="relative h-3 w-3 rounded-full bg-accent" />
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </p>
  );
}

export function Trouble({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2.5 rounded-[18px] bg-danger-soft px-4 py-3 text-[15px] leading-snug text-danger">
      <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

// Who does what, in three beads.
export function HowStrip({ items, label }: { items: How; label: string }) {
  return (
    <section aria-label={label} className="mt-9 @min-[60rem]:mt-auto @min-[60rem]:pt-6">
      <ol className="grid gap-3 @min-[44rem]:grid-cols-3">
        {items.map((it, i) => (
          <li key={it.text} className="lg relative flex items-center gap-4 rounded-[24px] p-3.5 pr-5" style={{ "--tint": WHO[it.who] } as CSSProperties}>
            <span aria-hidden className="lg-chip h-12 w-12 rounded-[16px]" style={it.who === "you" ? { color: "var(--accent-ink)" } : undefined}>
              {it.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-ink-2">{it.name}</span>
              <span className="block text-[16px] leading-snug font-semibold tracking-[-0.01em] text-ink">{it.text}</span>
            </span>
            {i < items.length - 1 && <ChevronRight size={18} strokeWidth={2.4} aria-hidden className="absolute top-1/2 -right-[15px] z-[1] hidden -translate-y-1/2 text-ink-2 @min-[44rem]:block" />}
          </li>
        ))}
      </ol>
    </section>
  );
}

// One question and its picture, side by side.
export function Split({ head, title, line, scene, children, how, howLabel }: { head: Head; title: string; line?: ReactNode; scene: ReactNode; children?: ReactNode; how?: How; howLabel?: string }) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="my-auto grid items-center gap-x-14 gap-y-9 @min-[60rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)]">
        <div className="flex min-w-0 flex-col items-start gap-4">
          <Kicker head={head} />
          <h2 className="prod-title text-ink">{title}</h2>
          {line && <p className="line-clamp-4 max-w-[30rem] text-[18px] leading-relaxed text-ink-2">{line}</p>}
          {children && <div className="mt-2 flex w-full flex-col items-start gap-4">{children}</div>}
        </div>
        <div className="min-w-0">{scene}</div>
      </div>
      {how && <HowStrip items={how} label={howLabel ?? ""} />}
    </div>
  );
}

// A page that needs the whole width (choosing the ideas, reading the scripts).
export function Wide({ head, title, line, actions, children }: { head: Head; title: string; line?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="flex min-w-0 flex-1 basis-80 flex-col gap-3">
          <Kicker head={head} />
          <h2 className="prod-title is-wide text-ink">{title}</h2>
          {line && <p className="text-[17px] text-ink-2">{line}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
