import type { CSSProperties, ReactNode } from "react";
import { Check, Clapperboard, MapPin, Palette, Play, Type } from "lucide-react";
import { cx } from "@/components/ui";
import { spreadDays } from "@/lib/production-steps";

// The pictures of the production pages (./stage.tsx): each shows what its step makes, from the
// client's own colours, fonts, dates and words. No hooks: drawn on the server or in a form.

// A pane of glass that floats over the drop.
function Pane({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("prod-float prod-pane glass absolute rounded-[22px]", className)}>{children}</div>;
}

// ------------------------------------------------------------ 1. the brand: a drop of glass

export function BrandScene({
  mode,
  words,
  colors,
  title,
  accent,
  reels,
  count,
}: {
  // answers: waiting for them; clear: nothing made yet; busy: being made; full: it is there.
  mode: "answers" | "clear" | "busy" | "full";
  words: { colors: string; fonts: string; reels: string };
  colors: string[];
  title?: CSSProperties;
  accent?: CSSProperties;
  reels: number;
  count?: string;
}) {
  const full = mode === "full";
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-[min(430px,46vh)] px-6 py-2">
      <div className={cx("prod-orb", !full && mode !== "busy" && "is-clear", mode === "busy" && "is-busy")}>
        <i />
        <i />
        <i />
        {mode === "answers" && <span className="absolute inset-0 flex items-center justify-center text-[76px] font-bold tracking-[-0.05em] text-ink tabular-nums">{count}</span>}
      </div>
      {mode !== "answers" && (
        <>
          <Pane className="top-[8%] right-0 flex h-[104px] w-[132px] flex-col justify-center px-4 @min-[72rem]:h-[120px] @min-[72rem]:w-[152px]">
            {full && title ? (
              <span className="flex items-baseline gap-1.5 text-white">
                <span className="text-[46px] leading-none uppercase" style={title}>
                  A
                </span>
                <span className="text-[44px] leading-none" style={accent}>
                  a
                </span>
              </span>
            ) : (
              <Type size={34} strokeWidth={1.8} className="text-white/80" />
            )}
            <span className="mt-1.5 text-[13px] font-medium text-white/80">{words.fonts}</span>
          </Pane>
          <Pane className="bottom-[9%] left-0 px-4 py-3.5">
            {full && colors.length ? (
              <span className="flex -space-x-2">
                {colors.slice(0, 5).map((c, i) => (
                  <span key={i} className="h-10 w-10 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4),inset_0_8px_10px_-6px_rgba(255,255,255,0.6),0_4px_10px_-4px_rgba(0,0,0,0.6)]" style={{ background: c }} />
                ))}
              </span>
            ) : (
              <Palette size={34} strokeWidth={1.8} className="text-white/80" />
            )}
            <span className="mt-2 block text-[13px] font-medium text-white/80">{words.colors}</span>
          </Pane>
          {reels > 0 && (
            <Pane className="right-[4%] bottom-0 flex items-center gap-3 px-4 py-3">
              <span className="flex h-[52px] w-[32px] items-center justify-center rounded-[9px] bg-white/20 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4)]">
                <Play size={14} fill="currentColor" />
              </span>
              <span className="leading-tight">
                {full && reels > 0 && <span className="block text-[26px] font-bold tracking-[-0.03em] text-white tabular-nums">{reels}</span>}
                <span className="block text-[13px] font-medium text-white/80">{words.reels}</span>
              </span>
            </Pane>
          )}
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------ 2 and 4. a month

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function MonthGrid({
  year,
  month,
  locale,
  videos = 0,
  busy,
  picked,
  onPick,
  from,
  head,
  size = "lg",
}: {
  year: number;
  month: number;
  locale: string;
  // How many days to light, spread over the month.
  videos?: number;
  busy?: boolean;
  // To choose a day ("2027-01-14"), no earlier than `from`.
  picked?: string | null;
  onPick?: (day: string) => void;
  from?: string;
  head?: ReactNode;
  size?: "lg" | "sm";
}) {
  const days = new Date(year, month + 1, 0).getDate();
  const blank = new Date(year, month, 1).getDay();
  const lit = new Map(spreadDays(videos, days).map((d, i) => [d, i]));
  const name = new Date(year, month, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
  return (
    <div className={cx("lg mx-auto w-full rounded-[32px] p-5", size === "lg" ? "max-w-[540px]" : "max-w-[460px]")}>
      <div className="flex min-h-10 items-center justify-between pb-2.5">
        <span className="text-[22px] font-semibold tracking-[-0.02em] text-ink first-letter:uppercase">{name}</span>
        {head}
      </div>
      <div className={cx("prod-days grid grid-cols-7 gap-1.5", busy && "is-busy")}>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} aria-hidden className="text-center text-[12px] font-medium text-muted uppercase">
            {new Date(2023, 0, 1 + i).toLocaleDateString(locale, { weekday: "narrow" })}
          </span>
        ))}
        {Array.from({ length: blank }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = i + 1;
          const key = iso(year, month, d);
          const at = lit.get(d);
          if (onPick)
            return (
              <button key={d} type="button" className="prod-day" data-lit={picked === key ? "" : undefined} aria-pressed={picked === key} disabled={!!from && key < from} onClick={() => onPick(key)} aria-label={new Date(year, month, d).toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric" })}>
                {d}
              </button>
            );
          return (
            <span key={d} aria-hidden className="prod-day" data-lit={at === undefined ? undefined : ""} style={at === undefined ? undefined : ({ "--i": at } as CSSProperties)}>
              {at === undefined ? d : <Play size={15} fill="currentColor" strokeWidth={0} />}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ 3. the scripts: sheets of glass

export function SheetsScene({ title, hook, writing, done, of }: { title?: string; hook?: string; writing?: boolean; done?: number; of?: number }) {
  return (
    <div aria-hidden className={cx("relative mx-auto my-3 aspect-[4/5] w-[74%] max-w-[min(320px,36vh)]", writing && "is-writing")}>
      <div className="prod-sheet lg" />
      <div className="prod-sheet lg" />
      <div className="prod-sheet glass flex flex-col p-6">
        <div className="flex items-center gap-3">
          <span className="lg-chip h-11 w-11 rounded-[14px]" style={{ "--tint": "var(--c1)" } as CSSProperties}>
            <Clapperboard size={20} />
          </span>
          {of ? (
            <span className="ml-auto text-[30px] font-bold tracking-[-0.03em] text-ink tabular-nums">
              {done}
              <span className="text-ink-2/60">/{of}</span>
            </span>
          ) : null}
        </div>
        {title && <p className="mt-5 line-clamp-3 text-[21px] leading-tight font-semibold tracking-[-0.02em] text-ink">{title}</p>}
        {hook ? <p className="mt-3 line-clamp-4 text-[15px] leading-snug text-ink-2">{hook}</p> : null}
        <div className="mt-auto flex flex-col gap-2.5">
          {[92, 74, 86, 52].map((w, i) => (
            <span key={w} className="prod-line" style={{ width: `${w}%`, "--i": i } as CSSProperties} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ 4. the shoot: a ticket

export function TicketScene({ day, month, time, place, who, videos }: { day: ReactNode; month: ReactNode; time: ReactNode; place?: string | null; who?: string | null; videos: string }) {
  return (
    <div className="lg mx-auto w-full max-w-[400px] overflow-hidden rounded-[34px]">
      <div className="flex items-end justify-between px-8 pt-8 pb-6">
        <span className="text-[118px] leading-[0.8] font-bold tracking-[-0.06em] text-ink tabular-nums">{day}</span>
        <span className="pb-1 text-right">
          <span className="block text-[22px] font-semibold text-ink first-letter:uppercase">{month}</span>
          <span className="block text-[18px] text-ink-2">{time}</span>
        </span>
      </div>
      <div className="mx-8 border-t border-dashed border-white/20" />
      <div className="flex flex-col gap-2.5 px-8 py-6 text-[16px] text-ink-2">
        <span className="flex items-center gap-3">
          <Clapperboard size={18} className="shrink-0 text-muted" aria-hidden /> {videos}
          {who && ` · ${who}`}
        </span>
        {place && (
          <span className="flex items-center gap-3">
            <MapPin size={18} className="shrink-0 text-muted" aria-hidden /> <span className="min-w-0 truncate">{place}</span>
          </span>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ every step: finished

export function DoneMark() {
  return (
    <span aria-hidden className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-success text-success-ink">
      <Check size={16} strokeWidth={3} />
    </span>
  );
}
