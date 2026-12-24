"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { cx } from "@/components/ui";
import { IconChip, smoothPath } from "@/components/analytics/figures";
import { TONE, type Tone } from "@/lib/analytics/tones";
import { useLang, useT } from "@/components/i18n";
import { compact, duration, full, numbers, pct } from "@/lib/analytics/format";
import { localeOf, type Lang } from "@/lib/i18n";

// The Analytics app's charts. Drawn here rather than with a library so they sit in the windows'
// glass like everything else: smooth thin lines with a soft glow and a fill of their colour,
// hairline grids, one colour per page, the studio's accent when there is a single series. Every
// chart answers the pointer and the keyboard, and has its numbers as a table one click away.
// Numbers follow the person's language. Values below zero (followers lost) go below the line.

// "money": whole dollars.
export type Unit = "number" | "percent" | "seconds" | "position" | "money";
// quiet: what the others are read against (a usual post): a thin dashed line, without a fill.
export type Series = { name: string; color: string; values: (number | null)[]; quiet?: boolean };

const SURFACE = "var(--chart-gap, #26262a)";
const dollars = (text: string, lang: Lang) => (lang === "fr" ? `${text}\u00a0$` : `$${text}`);
const show = (v: number, unit: Unit, lang: Lang): string => (unit === "money" ? dollars(full(v, lang), lang) : unit === "percent" ? pct(v, undefined, lang) : unit === "seconds" ? duration(v, lang) : unit === "position" ? numbers(lang).decimal(v) : full(v, lang));
// Axis labels: in full under ten thousand, short (10K) on an axis that reaches it.
function tick(v: number, unit: Unit, top: number, lang: Lang): string {
  if (unit === "money") return dollars(tick(v, "number", top, lang), lang);
  if (unit === "percent") return pct(v, 0, lang);
  if (unit === "seconds") return duration(v, lang);
  if (unit === "position") return v.toLocaleString(localeOf(lang));
  if (top < 10_000) return full(v, lang);
  return v === 0 ? "0" : v < 1_000_000 ? `${(v / 1000).toLocaleString(localeOf(lang), { maximumFractionDigits: 1 })}${lang === "fr" ? " k" : "K"}` : compact(v, lang);
}

type Scale = { bottom: number; top: number; ticks: number[] };

// Round ends for the axis, and its steps. From zero, unless `min` is given: a level (followers)
// reads better on an axis that starts just under it, and a flow that went below zero (followers
// lost on a day) gets an axis that goes below zero too.
function scale(max: number, unit: Unit, min?: number): Scale {
  const below = min !== undefined && min < 0;
  const high = Math.max(0, max);
  if (!(high > 0) && !below) return { bottom: 0, top: 1, ticks: [0] };
  const low = min === undefined || min >= high ? 0 : min;
  const raw = (high - low) / 4 || high / 4 || 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  if (unit === "number" && step < 1) step = 1;
  const bottom = below ? Math.floor(low / step) * step : low ? Math.max(0, Math.floor(low / step) * step) : 0;
  const count = Math.max(1, Math.ceil((high - bottom) / step - 1e-9));
  return { bottom, top: bottom + count * step, ticks: Array.from({ length: count + 1 }, (_, i) => bottom + i * step) };
}
const place = (v: number, s: Scale) => ((v - s.bottom) / (s.top - s.bottom)) * 100;

// Which labels to print along the bottom: all of them when they fit, else evenly spread.
function spread(n: number, room: number) {
  if (n <= room) return Array.from({ length: n }, (_, i) => i);
  const step = Math.ceil((n - 1) / (room - 1));
  const picked: number[] = [];
  for (let i = n - 1; i >= 0; i -= step) picked.unshift(i);
  return picked;
}

function Tip({ x, children, top = 6 }: { x: number; children: ReactNode; top?: number }) {
  return (
    <div
      role="status"
      className="lg-pop pointer-events-none absolute z-10 min-w-[130px] rounded-[14px] px-3.5 py-2.5 text-[12.5px] leading-snug whitespace-nowrap text-ink"
      style={{ left: `${x}%`, top, transform: x > 58 ? "translateX(calc(-100% - 14px))" : "translateX(14px)" }}
    >
      {children}
    </div>
  );
}

function Legend({ series }: { series: { name: string; color: string }[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-2 gap-y-1.5">
      {series.map((s) => (
        <li key={s.name} className="lg-row flex h-7 items-center gap-2 rounded-full px-3 text-[12.5px] text-ink-2">
          <span aria-hidden className="h-[8px] w-[8px] rounded-full" style={{ background: s.color, boxShadow: `0 0 calc(8px * var(--glow, 1)) ${s.color}` }} />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

function Frame({ axis, unit, labels, height, children }: { axis: Scale; unit: Unit; labels: { at: number; text: string; edge?: "start" | "end" }[]; height: number; children: ReactNode }) {
  const lang = useLang();
  // Dates along the bottom need about 62px each: on a narrow window (a phone) every second or
  // third one is left out, counting from the last, so they never run into each other.
  const strip = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const room = width ? Math.max(2, Math.floor(width / 62)) : labels.length;
  const every = Math.max(1, Math.ceil(labels.length / room));
  const shown = every === 1 ? labels : labels.filter((_, k) => (labels.length - 1 - k) % every === 0);
  return (
    <div className="relative" style={{ height }}>
      <div aria-hidden className="absolute top-2 bottom-[26px] left-0 w-[42px]">
        {axis.ticks.map((t) => (
          <span key={t} className="absolute right-2 translate-y-1/2 text-[11px] leading-none text-muted tabular-nums" style={{ bottom: `${place(t, axis)}%` }}>
            {tick(t, unit, axis.top, lang)}
          </span>
        ))}
      </div>
      <div className="absolute top-2 right-3 bottom-[26px] left-[42px]">
        {axis.ticks.map((t) => (
          <div
            key={t}
            aria-hidden
            className={cx("absolute inset-x-0 h-px", t === 0 ? "bg-white/[0.2]" : "bg-white/[0.055]")}
            style={{ bottom: `${place(t, axis)}%` }}
          />
        ))}
        {children}
      </div>
      <div ref={strip} aria-hidden className="absolute right-3 bottom-0 left-[42px] h-[18px]">
        {shown.map((l) => (
          <span
            key={`${l.at}-${l.text}`}
            className="absolute top-0 text-[11px] leading-none whitespace-nowrap text-muted"
            style={{ left: `${l.at}%`, transform: l.edge === "start" ? "none" : l.edge === "end" ? "translateX(-100%)" : "translateX(-50%)" }}
          >
            {l.text}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- lines

// One or several smooth lines over time, each with a soft glow and a fill of its colour down to
// zero; several get a legend. Days without a number are left out, not drawn as zero.
export function LineChart({ labels, series, unit = "number", height = 232, describe, level }: { labels: string[]; series: Series[]; unit?: Unit; height?: number; describe: string; level?: boolean }) {
  const t = useT();
  const uid = `line${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [at, setAt] = useState<number | null>(null);
  const n = labels.length;
  const known = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const lowest = known.length ? Math.min(...known) : 0;
  // A level (followers) is read on an axis that starts just under it; a flow starts at zero, or
  // below it when it went below.
  const axis = scale(Math.max(0, ...known), unit, level && known.length ? lowest : lowest < 0 ? lowest : undefined);
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - place(v, axis);
  // The fills fade out at zero (or at the bottom, on an axis that starts above zero).
  const base = axis.bottom > 0 ? 100 : y(0);
  const one = series.filter((s) => !s.quiet).length === 1;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - box.left) / Math.max(1, box.width)) * (n - 1)))));
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + (e.key === "ArrowLeft" ? -1 : 1))));
  };
  const picked = spread(n, 6);
  const dot = (color: string, size: number): CSSProperties => ({ width: size, height: size, background: color, boxShadow: `0 0 0 2px ${SURFACE}, 0 0 0 5px color-mix(in srgb, ${color} 28%, transparent), 0 0 calc(14px * var(--glow, 1)) ${color}` });
  return (
    <figure>
      {series.length > 1 && <Legend series={series} />}
      <Frame axis={axis} unit={unit} height={height} labels={picked.map((i, k) => ({ at: x(i), text: labels[i], edge: k === 0 && i === 0 ? "start" : k === picked.length - 1 ? "end" : undefined }))}>
        <div className="absolute inset-0 cursor-crosshair rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent/70" tabIndex={0} role="img" aria-label={describe} onPointerMove={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
          <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              {series.map((s, k) => (
                <linearGradient key={s.name} id={`${uid}-${k}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={Math.max(1, base)}>
                  <stop offset="0" style={{ stopColor: s.color, stopOpacity: `calc(${one ? 0.34 : 0.14} * var(--glow, 1))` }} />
                  <stop offset="1" style={{ stopColor: s.color, stopOpacity: 0 }} />
                </linearGradient>
              ))}
            </defs>
            {series.map((s, k) => {
              // A line per run of days that have a number.
              const runs: [number, number][][] = [];
              let run: [number, number][] = [];
              s.values.forEach((v, i) => {
                if (v === null) {
                  if (run.length) runs.push(run);
                  run = [];
                } else run.push([x(i), y(v)]);
              });
              if (run.length) runs.push(run);
              return runs.map((r, j) => {
                if (r.length < 2) return null;
                const d = smoothPath(r);
                if (s.quiet) return <path key={`${s.name}-${j}`} d={d} fill="none" style={{ stroke: s.color }} strokeWidth={1.6} strokeDasharray="4 4" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />;
                return (
                  <g key={`${s.name}-${j}`}>
                    <path d={`${d} L${r.at(-1)![0]} ${base} L${r[0][0]} ${base} Z`} fill={`url(#${uid}-${k})`} />
                    <path d={d} fill="none" style={{ stroke: s.color, strokeOpacity: "calc(0.2 * var(--glow, 1))" }} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <path d={d} fill="none" style={{ stroke: s.color }} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </g>
                );
              });
            })}
          </svg>
          {/* Where each line stands now, and any day that stands alone. */}
          {series.map((s) =>
            s.values.map((v, i) => {
              if (v === null || s.quiet) return null;
              const alone = s.values[i - 1] == null && s.values[i + 1] == null;
              const last = s.values.slice(i + 1).every((later) => later === null);
              if (!alone && !last) return null;
              return <span key={`${s.name}-${i}`} aria-hidden className="absolute -translate-x-1/2 translate-y-1/2 rounded-full" style={{ left: `${x(i)}%`, bottom: `${place(v, axis)}%`, ...dot(s.color, 9) }} />;
            }),
          )}
          {at !== null && (
            <>
              <span aria-hidden className="absolute inset-y-0 w-px bg-gradient-to-b from-white/0 via-white/35 to-white/0" style={{ left: `${x(at)}%` }} />
              {series.map((s) => {
                const v = s.values[at];
                return v === null ? null : <span key={s.name} aria-hidden className="absolute -translate-x-1/2 translate-y-1/2 rounded-full" style={{ left: `${x(at)}%`, bottom: `${place(v, axis)}%`, ...dot(s.color, 11) }} />;
              })}
              <Tip x={x(at)}>
                <p className="mb-1.5 text-[11.5px] font-medium text-muted">{labels[at]}</p>
                {series.map((s) => (
                  <p key={s.name} className="flex items-center gap-2 py-px">
                    <span aria-hidden className="h-[8px] w-[8px] rounded-full" style={{ background: s.color, boxShadow: `0 0 calc(8px * var(--glow, 1)) ${s.color}` }} />
                    <span className="font-semibold tabular-nums">{s.values[at] === null ? t("No number yet", "Pas encore de chiffre") : show(s.values[at]!, unit, t.lang)}</span>
                    <span className="text-muted">{s.name}</span>
                  </p>
                ))}
              </Tip>
            </>
          )}
        </div>
      </Frame>
    </figure>
  );
}

// ---------------------------------------------------------------- columns

// Upright glass bars for a handful of values (days, weeks, weekdays). `strong` marks the one the
// chart is about: it takes the colour, the others step back to grey. A value below zero hangs
// under the line, in `down` (followers lost), so a gain and a loss read apart by place and colour.
export function Columns({ labels, values, notes, color = "var(--accent)", down, unit = "number", height = 216, strong, faint, describe, legend }: { labels: string[]; values: number[]; notes?: string[]; color?: string; down?: string; unit?: Unit; height?: number; strong?: number; faint?: boolean[]; describe: string; legend?: { name: string; color: string }[] }) {
  const lang = useLang();
  const [at, setAt] = useState<number | null>(null);
  const lowest = Math.min(0, ...values);
  const axis = scale(Math.max(0, ...values), unit, lowest < 0 ? lowest : undefined);
  const zero = place(0, axis);
  const n = values.length;
  const center = (i: number) => ((i + 0.5) / n) * 100;
  const picked = spread(n, 13);
  return (
    <figure>
      {legend && legend.length > 1 && <Legend series={legend} />}
      <Frame axis={axis} unit={unit} height={height} labels={picked.map((i) => ({ at: center(i), text: labels[i] }))}>
        <div className="absolute inset-0 flex" role="img" aria-label={describe}>
          {values.map((v, i) => {
            const lit = !faint?.[i] && (strong === undefined || strong === i);
            const fill = faint?.[i] ? "color-mix(in srgb, var(--chart-rest, rgba(255,255,255,0.18)) 50%, transparent)" : lit ? (v < 0 && down ? down : color) : "var(--chart-rest, rgba(255,255,255,0.22))";
            const h = Math.abs(place(v, axis) - zero);
            return (
              <button
                key={i}
                type="button"
                aria-label={`${labels[i]}${lang === "fr" ? " :" : ":"} ${show(v, unit, lang)}${notes?.[i] ? `, ${notes[i]}` : ""}`}
                className="group relative h-full min-w-0 flex-1 rounded-[4px] focus-visible:outline-2 focus-visible:outline-accent/70"
                onPointerEnter={() => setAt(i)}
                onPointerLeave={() => setAt(null)}
                onFocus={() => setAt(i)}
                onBlur={() => setAt(null)}
              >
                <span
                  aria-hidden
                  className={cx("absolute left-1/2 w-[64%] max-w-[26px] -translate-x-1/2 transition-[filter] duration-150 group-hover:brightness-125", v < 0 ? "rounded-b-[5px]" : "rounded-t-[5px]")}
                  style={{
                    bottom: `${v < 0 ? zero - h : zero}%`,
                    height: `${h}%`,
                    minHeight: v !== 0 ? 2 : 0,
                    backgroundColor: fill,
                    backgroundImage: `var(--sheen, linear-gradient(${v < 0 ? 0 : 180}deg, rgba(255,255,255,0.34), rgba(255,255,255,0) 75%))`,
                    boxShadow: lit ? `inset 0 0 0 0.5px rgba(255,255,255,0.16), 0 0 calc(16px * var(--glow, 1)) -6px ${fill}` : undefined,
                  }}
                />
              </button>
            );
          })}
          {at !== null && (
            <Tip x={center(at)}>
              <p className="mb-0.5 text-[11.5px] font-medium text-muted">{labels[at]}</p>
              <p className="font-semibold tabular-nums">{show(values[at], unit, lang)}</p>
              {notes?.[at] && <p className="text-muted">{notes[at]}</p>}
            </Tip>
          )}
        </div>
      </Frame>
    </figure>
  );
}

// ---------------------------------------------------------------- heat grid

export type HeatCell = { value: number | null; tip: string };

// A grid where more is brighter, in one colour (the studio's accent). Rows are weekdays;
// columns are hours or parts of the day.
export function HeatGrid({ rows, columns, describe, less, more }: { rows: { label: string; cells: HeatCell[] }[]; columns: string[]; describe: string; less?: string; more?: string }) {
  const t = useT();
  const [at, setAt] = useState<[number, number] | null>(null);
  const max = Math.max(0, ...rows.flatMap((r) => r.cells.map((c) => c.value ?? 0)));
  const n = columns.length;
  const alpha = (v: number | null) => (v === null || max <= 0 ? 0 : 0.08 + 0.86 * Math.pow(v / max, 0.85));
  return (
    <figure>
      <div className="relative" role="img" aria-label={describe}>
        <div className="grid gap-[2px]" style={{ gridTemplateColumns: `34px repeat(${n}, minmax(0, 1fr))` }}>
          {rows.map((row, r) => (
            <div key={row.label} className="contents">
              <span className="flex items-center text-[11.5px] text-muted">{row.label}</span>
              {row.cells.map((cell, c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={cell.tip}
                  className={cx("h-[26px] rounded-[6px] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] transition-shadow focus-visible:outline-2 focus-visible:outline-accent/70", at?.[0] === r && at?.[1] === c && "shadow-[0_0_0_1.5px_rgba(255,255,255,0.75)]")}
                  style={{ background: cell.value === null ? "color-mix(in srgb, var(--color-white) 4%, transparent)" : `rgb(var(--accent-rgb) / ${alpha(cell.value).toFixed(3)})` }}
                  onPointerEnter={() => setAt([r, c])}
                  onPointerLeave={() => setAt(null)}
                  onFocus={() => setAt([r, c])}
                  onBlur={() => setAt(null)}
                />
              ))}
            </div>
          ))}
          <span />
          {columns.map((label, c) => (
            <span key={c} className="pt-1 text-center text-[10.5px] leading-none whitespace-nowrap text-muted">
              {label}
            </span>
          ))}
        </div>
        {at && (
          <Tip x={((at[1] + 0.5) / n) * 92 + 6} top={at[0] * 26 - 34}>
            <p className="font-medium">{rows[at[0]].cells[at[1]].tip}</p>
          </Tip>
        )}
      </div>
      <figcaption className="mt-3 flex items-center gap-2 text-[11.5px] text-muted">
        {less ?? t("Less", "Moins")}
        <span aria-hidden className="flex gap-[2px]">
          {[0.1, 0.3, 0.5, 0.7, 0.94].map((a) => (
            <span key={a} className="h-[10px] w-[18px] rounded-[3px]" style={{ background: `rgb(var(--accent-rgb) / ${a})` }} />
          ))}
        </span>
        {more ?? t("More", "Plus")}
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- a chart and its table

export type TableData = { head: string[]; rows: (string | number)[][] };

// The switch between a chart and its numbers, and those numbers.
export function TableToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      title={on ? t("Show the chart", "Afficher le graphique") : t("Show the numbers as a table", "Afficher les chiffres en tableau")}
      className="lg-row inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-ink-2 transition-colors hover:bg-white/[0.1] hover:text-ink"
    >
      {on ? <BarChart3 size={13} aria-hidden /> : <Table2 size={13} aria-hidden />}
      {on ? t("Chart", "Graphique") : t("Table", "Tableau")}
    </button>
  );
}

export function NumbersTable({ table }: { table: TableData }) {
  const lang = useLang();
  return (
    <div className="max-h-[300px] overflow-auto rounded-[14px] border border-white/[0.07]">
      <table className="w-full text-left text-[12.5px]">
        <thead className="sticky top-0 bg-[var(--chart-gap,#2a2a2e)] text-muted">
          <tr>
            {table.head.map((h, i) => (
              <th key={h} scope="col" className={cx("px-3 py-2 font-medium", i > 0 && "text-right")}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => (
            <tr key={r} className="border-t border-white/[0.05]">
              {row.map((cell, i) => (
                <td key={i} className={cx("px-3 py-1.5 text-ink-2", i > 0 && "text-right tabular-nums")}>
                  {typeof cell === "number" ? full(cell, lang) : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A pane of glass around a chart, with its numbers as a table one click away. An icon and a tone
// give its title a coloured bead.
export function ChartCard({ title, note, table, children, className, icon, tone }: { title: string; note?: ReactNode; table?: TableData; children: ReactNode; className?: string; icon?: ReactNode; tone?: Tone }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={cx("lg pane flex flex-col rounded-[24px] p-5", className)} style={tone ? ({ "--tint": TONE[tone] } as CSSProperties) : undefined}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <span className="pane-icon flex">
              <IconChip icon={icon} tone={tone ? TONE[tone] : undefined} size={30} />
            </span>
          )}
          <div className={cx("pane-name min-w-0", icon ? "pt-[4px]" : null)}>
            <h3 className="text-[15.5px] leading-[22px] font-semibold tracking-[-0.015em] text-ink">{title}</h3>
            {note && <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{note}</p>}
          </div>
        </div>
        {table && <TableToggle on={asTable} onToggle={() => setAsTable((v) => !v)} />}
      </div>
      {asTable && table ? <NumbersTable table={table} /> : children}
    </section>
  );
}
