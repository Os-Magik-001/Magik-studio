"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { BarChart3, ChevronDown, ChevronUp, ExternalLink, Table2 } from "lucide-react";
import { cx } from "@/components/ui";
import { IconChip, smoothPath } from "@/components/analytics/figures";
import { TONE, type Tone } from "@/lib/analytics/tones";
import { useLang, useT } from "@/components/i18n";
import { compact, duration, full, numbers, pct } from "@/lib/analytics/format";
import { l, localeOf, type L, type Lang } from "@/lib/i18n";

// The Analytics app's charts. Drawn here rather than with a library so they sit in the windows'
// glass like everything else: smooth thin lines with a soft glow and a fill of their colour,
// hairline grids, one colour per page, the studio's accent when there is a single series. Every
// chart answers the pointer and the keyboard, and has its numbers as a table one click away.
// Numbers follow the person's language. Values below zero (followers lost) go below the line.

export type Unit = "number" | "percent" | "seconds" | "position";
export type Series = { name: string; color: string; values: (number | null)[] };

const SURFACE = "#26262a";
const show = (v: number, unit: Unit, lang: Lang) => (unit === "percent" ? pct(v, undefined, lang) : unit === "seconds" ? duration(v, lang) : unit === "position" ? numbers(lang).decimal(v) : full(v, lang));
// Axis labels: in full under ten thousand, short (10K) on an axis that reaches it.
function tick(v: number, unit: Unit, top: number, lang: Lang) {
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
  if (!(high > 0) && !below) return { bottom: 0, top: 1, ticks: [0, 1] };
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
          <span aria-hidden className="h-[8px] w-[8px] rounded-full" style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }} />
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
            className={cx("absolute inset-x-0", t === 0 ? "h-px bg-white/[0.22]" : "h-0 border-t border-dashed border-white/[0.07]")}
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
  const one = series.length === 1;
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
  const dot = (color: string, size: number): CSSProperties => ({ width: size, height: size, background: color, boxShadow: `0 0 0 2px ${SURFACE}, 0 0 0 5px color-mix(in srgb, ${color} 28%, transparent), 0 0 14px ${color}` });
  return (
    <figure>
      {series.length > 1 && <Legend series={series} />}
      <Frame axis={axis} unit={unit} height={height} labels={picked.map((i, k) => ({ at: x(i), text: labels[i], edge: k === 0 && i === 0 ? "start" : k === picked.length - 1 ? "end" : undefined }))}>
        <div className="absolute inset-0 cursor-crosshair rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent/70" tabIndex={0} role="img" aria-label={describe} onPointerMove={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
          <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              {series.map((s, k) => (
                <linearGradient key={s.name} id={`${uid}-${k}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={Math.max(1, base)}>
                  <stop offset="0" style={{ stopColor: s.color, stopOpacity: one ? 0.34 : 0.14 }} />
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
                return (
                  <g key={`${s.name}-${j}`}>
                    <path d={`${d} L${r.at(-1)![0]} ${base} L${r[0][0]} ${base} Z`} fill={`url(#${uid}-${k})`} />
                    <path d={d} fill="none" style={{ stroke: s.color }} strokeOpacity={0.2} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <path d={d} fill="none" style={{ stroke: s.color }} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </g>
                );
              });
            })}
          </svg>
          {/* Where each line stands now, and any day that stands alone. */}
          {series.map((s) =>
            s.values.map((v, i) => {
              if (v === null) return null;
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
                    <span aria-hidden className="h-[8px] w-[8px] rounded-full" style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }} />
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
            const fill = faint?.[i] ? "rgba(255,255,255,0.09)" : lit ? (v < 0 && down ? down : color) : "rgba(255,255,255,0.22)";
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
                    backgroundImage: `linear-gradient(${v < 0 ? 0 : 180}deg, rgba(255,255,255,0.34), rgba(255,255,255,0) 75%)`,
                    boxShadow: lit ? `inset 0 0 0 0.5px rgba(255,255,255,0.16), 0 0 16px -6px ${fill}` : undefined,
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
                  style={{ background: cell.value === null ? "rgba(255,255,255,0.035)" : `rgb(var(--accent-rgb) / ${alpha(cell.value).toFixed(3)})` }}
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

// A pane of glass around a chart, with its numbers as a table one click away. An icon and a tone
// give its title a coloured bead.
export function ChartCard({ title, note, table, children, className, icon, tone }: { title: string; note?: ReactNode; table?: TableData; children: ReactNode; className?: string; icon?: ReactNode; tone?: Tone }) {
  const t = useT();
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={cx("lg flex flex-col rounded-[24px] p-5", className)} style={tone ? ({ "--tint": TONE[tone] } as CSSProperties) : undefined}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {icon && <IconChip icon={icon} tone={tone ? TONE[tone] : undefined} size={30} />}
          <div className={cx("min-w-0", icon ? "pt-[4px]" : null)}>
            <h3 className="text-[15.5px] leading-[22px] font-semibold tracking-[-0.015em] text-ink">{title}</h3>
            {note && <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{note}</p>}
          </div>
        </div>
        {table && (
          <button
            type="button"
            onClick={() => setAsTable((v) => !v)}
            aria-pressed={asTable}
            title={asTable ? t("Show the chart", "Afficher le graphique") : t("Show the numbers as a table", "Afficher les chiffres en tableau")}
            className="lg-row inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-ink-2 transition-colors hover:bg-white/[0.1] hover:text-ink"
          >
            {asTable ? <BarChart3 size={13} aria-hidden /> : <Table2 size={13} aria-hidden />}
            {asTable ? t("Chart", "Graphique") : t("Table", "Tableau")}
          </button>
        )}
      </div>
      {asTable && table ? (
        <div className="max-h-[300px] overflow-auto rounded-[14px] border border-white/[0.07]">
          <table className="w-full text-left text-[12.5px]">
            <thead className="sticky top-0 bg-[#2a2a2e] text-muted">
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
                      {typeof cell === "number" ? full(cell, t.lang) : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

// ---------------------------------------------------------------- posts

export type PostLine = {
  id: string;
  caption: string;
  url: string | null;
  thumb: string | null;
  format: string;
  page: string;
  color: string;
  when: string;
  // Sortable numbers; null when the platform doesn't give one.
  posted: number;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  rate: number | null;
  watch: number | null;
};

type SortKey = "posted" | "views" | "reach" | "likes" | "comments" | "shares" | "saves" | "rate" | "watch";

const COLUMNS: { key: SortKey; label: L; title?: L }[] = [
  { key: "views", label: l("Views", "Vues") },
  { key: "reach", label: l("Reach", "Portée"), title: l("People who saw it at least once", "Personnes qui l'ont vue au moins une fois") },
  { key: "likes", label: l("Likes", "J'aime") },
  { key: "comments", label: l("Comments", "Commentaires") },
  { key: "shares", label: l("Shares", "Partages") },
  { key: "saves", label: l("Saves", "Enregistrements") },
  { key: "rate", label: l("Reactions", "Réactions"), title: l("Likes, comments, shares and saves, per 100 views", "J'aime, commentaires, partages et enregistrements, pour 100 vues") },
  { key: "watch", label: l("Watched", "Visionnage"), title: l("How long people watch on average", "Durée moyenne de visionnage") },
];

// Every post of the period, sortable by any number. Columns nobody has a number for are hidden.
export function PostsTable({ posts, showPage }: { posts: PostLine[]; showPage: boolean }) {
  const t = useT();
  const { compact, duration, pct } = numbers(t.lang);
  const [sort, setSort] = useState<{ key: SortKey; down: boolean }>({ key: "views", down: true });
  const [all, setAll] = useState(false);
  const columns = COLUMNS.filter((c) => posts.some((p) => p[c.key] !== null));
  const sorted = [...posts].sort((a, b) => {
    const d = (a[sort.key] ?? -1) - (b[sort.key] ?? -1);
    return sort.down ? -d : d;
  });
  const shown = all ? sorted : sorted.slice(0, 8);
  const head = (key: SortKey, label: string, title?: string, left?: boolean) => (
    <th key={key} scope="col" aria-sort={sort.key === key ? (sort.down ? "descending" : "ascending") : "none"} className={cx("px-2.5 py-2.5 font-medium whitespace-nowrap", !left && "text-right")}>
      <button type="button" title={title} onClick={() => setSort((s) => ({ key, down: s.key === key ? !s.down : true }))} className={cx("inline-flex items-center gap-0.5 rounded hover:text-ink", sort.key === key ? "text-ink" : "text-muted")}>
        {label}
        {sort.key === key && (sort.down ? <ChevronDown size={13} aria-hidden /> : <ChevronUp size={13} aria-hidden />)}
      </button>
    </th>
  );
  const cell = (p: PostLine, key: SortKey) => {
    const v = p[key];
    if (v === null) return <span className="text-muted/60">·</span>;
    return key === "rate" ? pct(v, 1) : key === "watch" ? duration(v) : compact(v);
  };
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="text-[12px]">
            <tr className="border-b border-white/[0.07]">
              {head("posted", t("Post", "Publication"), t("Sort by date", "Trier par date"), true)}
              {columns.map((c) => head(c.key, t(c.label), c.title && t(c.title)))}
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className="border-b border-white/[0.045] last:border-0 hover:bg-white/[0.03]">
                <td className="px-2.5 py-2.5">
                  <div className="flex items-center gap-3">
                    <Thumb src={p.thumb} format={p.format} />
                    <div className="min-w-0">
                      <p className="flex max-w-[340px] items-center gap-1.5 text-[13px] font-medium text-ink">
                        <span className="truncate">{p.caption || p.format}</span>
                        {p.url && (
                          <a href={p.url} target="_blank" rel="noreferrer" aria-label={t("Open the post", "Ouvrir la publication")} className="shrink-0 text-muted hover:text-ink">
                            <ExternalLink size={12} aria-hidden />
                          </a>
                        )}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted">
                        {showPage && (
                          <>
                            <span aria-hidden className="h-[7px] w-[7px] rounded-full" style={{ background: p.color }} />
                            {p.page}
                            <span aria-hidden>·</span>
                          </>
                        )}
                        {p.format} · {p.when}
                      </p>
                    </div>
                  </div>
                </td>
                {columns.map((c) => (
                  <td key={c.key} className={cx("px-2.5 py-2.5 text-right tabular-nums", sort.key === c.key ? "font-semibold text-ink" : "text-ink-2")}>
                    {cell(p, c.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > 8 && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 inline-flex h-8 items-center rounded-full bg-white/[0.07] px-3.5 text-[13px] font-medium text-ink-2 hover:bg-white/[0.13] hover:text-ink">
          {all ? t("Show fewer", "En afficher moins") : t(`Show all ${sorted.length} posts`, `Afficher les ${sorted.length} publications`)}
        </button>
      )}
    </div>
  );
}

// A post's picture. Meta's picture links stop working after a while: when one does, or when
// there is none, the format's first letter stands in.
function Thumb({ src, format }: { src: string | null; format: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex h-[44px] w-[44px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white/[0.07] text-[13px] font-semibold text-muted">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        format.slice(0, 1)
      )}
    </span>
  );
}
