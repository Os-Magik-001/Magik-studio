"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ChevronRight, Info as InfoIcon } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { smoothPath } from "@/components/analytics/figures";
import { chipLook } from "@/components/analytics/looks";
import { numbers } from "@/lib/analytics/format";
import { localeOf, type Lang } from "@/lib/i18n";

// The statistics as Instagram's own insights show them: white, no boxes, grey tiles, one magenta
// line against a dashed one, bars on a grey track, and an (i) beside each title that explains its
// words. The colours are the sheet's (.sheet in globals.css); on the desktop's dark glass the same
// pieces take the desktop's.

const LINE = "var(--line, #e64bc9)";
const LINE_2 = "var(--line-2, #8f79ff)";
const QUIET = "var(--line-quiet, #9a9aa3)";

// ---------------------------------------------------------------- titles and their words

export type Word = { term: string; text: string };

// The (i): a sheet with what each word means. `foot`: said under them all.
export function Info({ about, words, foot }: { about: string; words: Word[]; foot?: string }) {
  const t = useT();
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()} aria-label={t(`What this means: ${about}`, `Ce que ça veut dire : ${about}`)} className="-m-2 inline-flex rounded-full p-2 text-ink hover:opacity-60 focus-visible:outline-2 focus-visible:outline-accent">
        <InfoIcon size={16} strokeWidth={2} aria-hidden />
      </button>
      {/* A press outside it, or Escape, closes it. */}
      <dialog ref={box} aria-labelledby={id} className="words" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className="px-6 pt-3 pb-7">
          <span aria-hidden className="mx-auto mb-5 block h-1 w-10 rounded-full bg-ink/25" />
          <h2 id={id} className="sr-only">
            {about}
          </h2>
          <dl className="flex flex-col gap-4">
            {words.map((w) => (
              <div key={w.term}>
                <dt className="text-[15px] font-semibold text-ink">{w.term}</dt>
                <dd className="mt-1 text-[14.5px] leading-snug text-muted">{w.text}</dd>
              </div>
            ))}
          </dl>
          {foot && <p className="mt-5 border-t border-line pt-4 text-[13px] text-muted">{foot}</p>}
          <button type="button" onClick={() => box.current?.close()} className="mt-6 h-11 w-full rounded-full bg-ink/[0.08] text-[15px] font-semibold text-ink hover:bg-ink/[0.13]">
            {t("OK", "OK")}
          </button>
        </div>
      </dialog>
    </>
  );
}

export function Title({ children, note, words, foot, aside }: { children: string; note?: ReactNode; words?: Word[]; foot?: string; aside?: ReactNode }) {
  return (
    <div className="mb-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="text-[18px] leading-6 font-bold tracking-[-0.02em] text-ink">{children}</h3>
          {words && <Info about={children} words={words} foot={foot} />}
        </div>
        {aside}
      </div>
      {note && <p className="mt-0.5 text-[13.5px] leading-snug text-muted">{note}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- tabs and chips

const tabLook = (on: boolean) => cx("relative flex h-12 flex-1 items-center justify-center px-4 text-[15px] whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent", on ? "font-semibold text-ink" : "font-medium text-muted hover:text-ink");
const Under = () => <span aria-hidden className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-ink" />;

// Tabs that are pages of their own (the address changes).
export function LinkTabs({ items, active, label }: { items: { key: string; label: string; href: string }[]; active: string; label: string }) {
  return (
    <nav aria-label={label} className="flex overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((x) => (
        <Link key={x.key} href={x.href} scroll={false} aria-current={x.key === active ? "page" : undefined} className={tabLook(x.key === active)}>
          {x.label}
          {x.key === active && <Under />}
        </Link>
      ))}
    </nav>
  );
}

// Tabs of one page: they stay at the top while it scrolls.
export function Tabs({ items, label }: { items: { key: string; label: string; body: ReactNode }[]; label: string }) {
  const id = useId();
  const [key, setKey] = useState(items[0]?.key);
  const on = items.find((x) => x.key === key) ?? items[0];
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = items[(items.indexOf(on) + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
    setKey(next.key);
    document.getElementById(`${id}-${next.key}`)?.focus();
  };
  if (!on) return null;
  return (
    <div className="min-w-0">
      <div role="tablist" aria-label={label} onKeyDown={keys} className="sticky top-0 z-20 flex border-b border-line bg-bg">
        {items.map((x) => (
          <button key={x.key} type="button" role="tab" id={`${id}-${x.key}`} aria-selected={x === on} aria-controls={`${id}-${x.key}-panel`} tabIndex={x === on ? 0 : -1} onClick={() => setKey(x.key)} className={tabLook(x === on)}>
            {x.label}
            {x === on && <Under />}
          </button>
        ))}
      </div>
      {items.map((x) => (
        <div key={x.key} role="tabpanel" id={`${id}-${x.key}-panel`} aria-labelledby={`${id}-${x.key}`} hidden={x !== on} className="pt-6">
          {x.body}
        </div>
      ))}
    </div>
  );
}

export function Chips<K extends string>({ items, value, onPick, label }: { items: { key: K; label: string }[]; value: K; onPick: (key: K) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((x) => (
        <button key={x.key} type="button" aria-pressed={x.key === value} onClick={() => onPick(x.key)} className={chipLook(x.key === value)}>
          {x.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- numbers

// How a number moved, in one word's room: green when it moved the good way, grey otherwise.
export function Moved({ change, gained, lowerIsBetter }: { change?: number | null; gained?: number | null; lowerIsBetter?: boolean }) {
  const t = useT();
  const { full, pct } = numbers(t.lang);
  if (gained != null) return gained === 0 ? <span className="text-muted">{t("No change", "Stable")}</span> : <span className={cx("tabular-nums", gained > 0 ? "text-success" : "text-muted")}>{`${gained > 0 ? "+" : "−"}${full(Math.abs(gained))}`}</span>;
  if (change == null) return null;
  if (Math.abs(change) < 0.005) return <span className="text-muted">{t("No change", "Stable")}</span>;
  return (
    <span className={cx("tabular-nums", change > 0 !== !!lowerIsBetter ? "text-success" : "text-muted")}>
      <span aria-hidden>{change > 0 ? "↑" : "↓"}</span>
      <span className="sr-only">{change > 0 ? t("up", "en hausse de") : t("down", "en baisse de")}</span> {pct(Math.abs(change))}
    </span>
  );
}

export type TileData = { label: string; value: string; change?: number | null; gained?: number | null; lowerIsBetter?: boolean };

// The grey tiles of a summary: two by two, more on a line where there is room.
export function Tiles({ tiles, tight, className }: { tiles: TileData[]; tight?: boolean; className?: string }) {
  return (
    <dl className={cx("grid grid-cols-2", tight ? "gap-2" : "gap-3", className)}>
      {tiles.map((x) => (
        <div key={x.label} className={cx("min-w-0 rounded-[14px] bg-tile", tight ? "px-3 py-3" : "px-4 py-4")}>
          <dt className={cx("truncate font-medium text-muted", tight ? "text-[12px]" : "text-[13px]")}>{x.label}</dt>
          <dd className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
            <span className={cx("font-display leading-none font-bold tracking-[-0.02em] text-ink tabular-nums", tight ? "text-[21px]" : "text-[24px]")}>{x.value}</span>
            <span className="text-[13px] font-medium">
              <Moved change={x.change} gained={x.gained} lowerIsBetter={x.lowerIsBetter} />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

// A line of a list: a name and its number, then where it comes from.
export function Line({ label, value, parts, href }: { label: string; value: string; parts?: { label: string; value: string }[]; href?: string }) {
  const body = (
    <>
      <span className="flex items-baseline justify-between gap-4 text-[15.5px]">
        <span className="min-w-0 truncate text-ink">{label}</span>
        <span className="font-bold text-ink tabular-nums">{value}</span>
      </span>
      {parts?.map((p) => (
        <span key={p.label} className="mt-0.5 flex items-baseline justify-between gap-4 text-[13px] text-muted">
          <span>{p.label}</span>
          <span className="tabular-nums">{p.value}</span>
        </span>
      ))}
    </>
  );
  return <li className="py-2.5">{href ? <Link href={href}>{body}</Link> : body}</li>;
}

// A rate with its icon in a grey circle, and where it stands against the usual one.
export function Rate({ icon, label, value, against, good }: { icon: ReactNode; label: string; value: string; against?: "higher" | "lower" | "usual" | null; good?: boolean }) {
  const t = useT();
  return (
    <li className="flex items-center gap-3.5 py-2.5">
      <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tile text-ink [&>svg]:h-[21px] [&>svg]:w-[21px] [&>svg]:stroke-[1.9]">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-[15.5px] font-medium text-ink">{label}</span>
      <span className="text-right leading-tight">
        <span className="block text-[15.5px] font-bold text-ink tabular-nums">{value}</span>
        {against && <span className={cx("text-[13px] font-medium", good ? "text-success" : "text-muted")}>{against === "higher" ? t("Higher", "Plus élevé") : against === "lower" ? t("Lower", "Plus bas") : t("Usual", "Habituel")}</span>}
      </span>
    </li>
  );
}

export type Bar = { label: string; share: number; second?: boolean };

// Shares of a whole: the name, a bar on a grey track, the share.
export function Bars({ rows }: { rows: Bar[] }) {
  const t = useT();
  const { pct } = numbers(t.lang);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="block truncate text-[14.5px] text-ink">{r.label}</span>
          <span className="mt-1 flex items-center gap-4">
            <span aria-hidden className="h-[7px] flex-1 overflow-hidden rounded-full bg-tile">
              <span className="block h-full rounded-full" style={{ width: `${Math.max(1, Math.min(100, r.share * 100))}%`, background: r.second ? LINE_2 : LINE }} />
            </span>
            <span className="w-[54px] text-right text-[14.5px] font-semibold text-ink tabular-nums">{pct(r.share, 1)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// Several lists of shares, one at a time.
export function BarTabs({ groups, label }: { groups: { key: string; label: string; rows: Bar[] }[]; label: string }) {
  const [key, setKey] = useState(groups[0]?.key);
  const on = groups.find((g) => g.key === key) ?? groups[0];
  if (!on) return null;
  return (
    <>
      {groups.length > 1 && <Chips items={groups} value={on.key} onPick={setKey} label={label} />}
      <div className={groups.length > 1 ? "mt-5" : undefined}>
        <Bars key={on.key} rows={on.rows} />
      </div>
    </>
  );
}

// A line that leads elsewhere.
export function Onward({ icon, children, href, outside }: { icon?: ReactNode; children: ReactNode; href: string; outside?: boolean }) {
  return (
    <Link href={href} {...(outside ? { target: "_blank", rel: "noreferrer" } : {})} className="flex min-h-12 items-center gap-3 rounded-[12px] text-[15.5px] text-ink hover:opacity-65 focus-visible:outline-2 focus-visible:outline-accent">
      <span aria-hidden className="[&>svg]:h-5 [&>svg]:w-5">
        {icon}
      </span>
      <span className="flex-1">{children}</span>
      <ChevronRight size={19} aria-hidden className="text-muted" />
    </Link>
  );
}

// ---------------------------------------------------------------- the chart

const short = (v: number, lang: Lang) => (v < 1000 ? String(Math.round(v)) : v < 1_000_000 ? `${(v / 1000).toLocaleString(localeOf(lang), { maximumFractionDigits: 1 })}${lang === "fr" ? "\u00a0k" : "K"}` : `${(v / 1_000_000).toLocaleString(localeOf(lang), { maximumFractionDigits: 1 })}${lang === "fr" ? "\u00a0M" : "M"}`);

// Three round marks: the bottom, the middle and the top. A level (followers) starts just under its
// lowest point, the rest at zero, or below it when a day went below.
function marks(values: number[], level?: boolean): [number, number, number] {
  const max = Math.max(0, ...values);
  const min = values.length ? Math.min(...values) : 0;
  const from = level ? min : Math.min(0, min);
  if (max <= from) return [Math.max(0, from - 1), from, from + 1];
  let step = 1;
  for (let pow = 10 ** Math.floor(Math.log10((max - from) / 2 || 1)); ; pow *= 10) {
    const found = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].map((m) => m * pow).find((s) => (pow >= 10 || Number.isInteger(s)) && Math.floor(from / s) * s + 2 * s >= max);
    if (found) {
      step = found;
      break;
    }
  }
  const bottom = Math.floor(from / step) * step;
  return [bottom, bottom + step, bottom + 2 * step];
}

export type Trend = {
  // One value a step, from the first; a step not read yet has none.
  main: (number | null)[];
  // What it is read against, dashed.
  usual?: (number | null)[];
  level?: boolean;
};

export type TrendLine = Trend & { key: string; label: string };

export function TrendChart({ main, usual, level, share, labels, ticks, names, height = 210, describe }: Trend & { share?: boolean; labels: string[]; ticks: { at: number; label: string }[]; names?: { main: string; usual?: string; before?: boolean }; height?: number; describe: string }) {
  const t = useT();
  const { full, pct } = numbers(t.lang);
  const [at, setAt] = useState<number | null>(null);
  const n = labels.length;
  const known = [...main, ...(usual ?? [])].filter((v): v is number => v !== null);
  const axis = share ? ([0, 0.5, 1] as const) : marks(known, level);
  const x = (i: number) => (n < 2 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - ((v - axis[0]) / (axis[2] - axis[0])) * 100;
  const path = (values: (number | null)[]) => {
    const points = values.flatMap((v, i): [number, number][] => (v === null ? [] : [[x(i), y(v)]]));
    return points.length > 1 ? smoothPath(points) : null;
  };
  const [line, dashed] = [path(main), usual ? path(usual) : null];
  const say = (v: number) => (share ? pct(v, 0) : full(v));
  const last = main.findLastIndex((v) => v !== null);
  const lone = main.filter((v) => v !== null).length === 1 ? last : -1;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / Math.max(1, box.width)) * (n - 1)))));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(n - 1, (i ?? Math.max(0, last)) + (e.key === "ArrowLeft" ? -1 : 1))));
  };
  const [mine, theirs] = at === null ? [null, null] : [main[at], usual?.[at] ?? null];
  return (
    <figure>
      {/* Room above the plot for the bubble. */}
      <div className="relative pt-[58px]" style={{ height: height + 84 }}>
        <div className="relative ml-[46px]" style={{ height }}>
          {axis.map((v) => (
            <div key={v} aria-hidden className="absolute inset-x-0 h-px bg-line" style={{ top: `${y(v)}%` }}>
              <span className="absolute right-full mr-2.5 -translate-y-1/2 text-[12.5px] leading-none whitespace-nowrap text-muted tabular-nums">{share ? (v ? pct(v, 0) : "0") : short(v, t.lang)}</span>
            </div>
          ))}
          <div className="absolute inset-0 cursor-crosshair touch-pan-y rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent" tabIndex={0} role="img" aria-label={describe} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
            <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
              {dashed && <path d={dashed} fill="none" style={{ stroke: QUIET }} strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />}
              {line && <path d={line} fill="none" style={{ stroke: LINE }} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            </svg>
            {lone >= 0 && <span aria-hidden className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x(lone)}%`, top: `${y(main[lone]!)}%`, background: LINE }} />}
            {at !== null && (mine !== null || theirs !== null) && (
              <>
                <span aria-hidden className="absolute -top-2 bottom-0 border-l border-dashed border-muted" style={{ left: `${x(at)}%` }} />
                <div role="status" className="bubble pointer-events-none absolute bottom-full mb-2 min-w-[72px] -translate-x-1/2 rounded-[12px] px-3.5 py-2 text-center whitespace-nowrap" style={{ left: `clamp(24px, ${x(at)}%, calc(100% - 30px))` }}>
                  <p className="text-[14.5px] leading-tight font-bold text-ink tabular-nums">{say((mine ?? theirs)!)}</p>
                  <p className="text-[12.5px] leading-tight text-muted">
                    {labels[at]}
                    {mine !== null && theirs !== null && (
                      <>
                        {" · "}
                        <span className="tabular-nums">{names?.before ? t(`before: ${say(theirs)}`, `avant : ${say(theirs)}`) : t(`usually ${say(theirs)}`, `d'habitude ${say(theirs)}`)}</span>
                      </>
                    )}
                  </p>
                </div>
              </>
            )}
          </div>
          <div aria-hidden className="absolute inset-x-0 top-full pt-2">
            {ticks.map((m) => (
              <span key={m.at} className="absolute text-[12.5px] leading-none whitespace-nowrap text-muted" style={{ left: `${x(m.at)}%`, transform: m.at === 0 ? "none" : m.at === n - 1 ? "translateX(-100%)" : "translateX(-50%)" }}>
                {m.label}
              </span>
            ))}
          </div>
        </div>
      </div>
      {names && (
        <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
          <Key color={LINE}>{names.main}</Key>
          {dashed && names.usual && <Key color={QUIET}>{names.usual}</Key>}
        </figcaption>
      )}
    </figure>
  );
}

const Key = ({ color, children }: { color: string; children: ReactNode }) => (
  <span className="flex items-center gap-2">
    <span aria-hidden className="h-[9px] w-[9px] rounded-full" style={{ background: color }} />
    {children}
  </span>
);

// Several numbers over the same time, one at a time.
export function Trends({ metrics, empty, ...chart }: { metrics: TrendLine[]; empty: string } & Omit<Parameters<typeof TrendChart>[0], keyof Trend | "share">) {
  const t = useT();
  const [key, setKey] = useState(metrics[0]?.key);
  const on = metrics.find((m) => m.key === key) ?? metrics[0];
  if (!on) return null;
  const drawn = [...on.main, ...(on.usual ?? [])].some((v) => v !== null);
  return (
    <>
      {metrics.length > 1 && <Chips items={metrics} value={on.key} onPick={setKey} label={t("Number shown", "Chiffre affiché")} />}
      {drawn ? <TrendChart key={on.key} {...chart} main={on.main} usual={on.usual} level={on.level} describe={`${on.label}. ${chart.describe}`} /> : <p className="py-14 text-center text-[14px] text-muted">{empty}</p>}
    </>
  );
}
