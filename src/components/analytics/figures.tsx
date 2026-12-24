"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Globe, Search } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { numbers } from "@/lib/analytics/format";
import { TONE, type Tone } from "@/lib/analytics/tones";
import { KIND, type Kind } from "@/lib/analytics/types";

// The Analytics app's figures that need no pointer: number tiles, ranked bars, split bars and
// plain tables. (The charts that answer the pointer are in ./charts.) Client components so they
// read the language themselves; they are also drawn by the server's pages. They sit on liquid
// glass (.lg in globals.css): a pane with light on its rim and, with a tone, a glow of its colour.


const tint = (tone?: Tone | string): CSSProperties | undefined => (tone ? ({ "--tint": tone in TONE ? TONE[tone as Tone] : tone } as CSSProperties) : undefined);

// A coloured glass bead with an icon. The icon comes drawn (`<Eye />`): a server page can't hand
// a client component the icon itself. The bead sizes it.
export function IconChip({ icon, tone = "accent", size = 34 }: { icon: ReactNode; tone?: Tone | string; size?: number }) {
  return (
    <span aria-hidden className="lg-chip [&>svg]:h-1/2 [&>svg]:w-1/2 [&>svg]:stroke-[2.2]" style={{ ...tint(tone), width: size, height: size, borderRadius: size * 0.32 }}>
      {icon}
    </span>
  );
}

// How a number moved against the period before, as a pill: green when it moved the good way.
export function Delta({ change, lowerIsBetter, label }: { change: number | null; lowerIsBetter?: boolean; label?: string }) {
  const t = useT();
  if (change === null) return null;
  const { pct } = numbers(t.lang);
  const flat = Math.abs(change) < 0.005;
  const good = flat ? null : change > 0 !== !!lowerIsBetter;
  const Icon = change >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={cx("lg-delta", good === null ? "bg-white/[0.07] text-muted" : good ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
        {!flat && <Icon size={13} strokeWidth={2.4} aria-hidden />}
        {!flat && <span className="sr-only">{change >= 0 ? t("up", "en hausse") : t("down", "en baisse")}</span>}
        {flat ? t("No change", "Stable") : pct(Math.abs(change))}
      </span>
      {label && <span className="text-[12.5px] text-muted">{label}</span>}
    </span>
  );
}

// A small curve under a tile: the shape of the period, nothing to read off. A soft fill of its
// colour below the line, and a lit dot where it stands now.
function Spark({ values, color }: { values: (number | null)[]; color: string }) {
  const id = `spark${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 3) return null;
  const max = Math.max(...known);
  const min = Math.min(...known);
  const span = max - min || 1;
  const pts = values.map((v, i) => (v === null ? null : ([(i / (values.length - 1)) * 100, 30 - ((v - min) / span) * 24] as [number, number]))).filter((p): p is [number, number] => p !== null);
  const line = smoothPath(pts);
  const last = pts.at(-1)!;
  return (
    <div className="relative mt-3 h-[34px]">
      <svg aria-hidden viewBox="0 0 100 34" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: color, stopOpacity: "calc(0.32 * var(--glow, 1))" }} />
            <stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <path d={`${line} L${last[0]} 34 L${pts[0][0]} 34 Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" style={{ stroke: color, strokeOpacity: "calc(0.22 * var(--glow, 1))" }} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path d={line} fill="none" style={{ stroke: color }} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span aria-hidden className="absolute h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${last[0]}%`, top: `${(last[1] / 34) * 100}%`, background: color, boxShadow: `0 0 0 2px var(--chart-gap, #26262a), 0 0 calc(10px * var(--glow, 1)) ${color}` }} />
    </div>
  );
}

// A line the size of a word, for a table row: the shape of the period in the page's colour.
// `wide`: as wide as its place.
export function TinySpark({ values, color, wide }: { values: (number | null)[]; color: string; wide?: boolean }) {
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 3) return <span className="text-muted/60">·</span>;
  const max = Math.max(...known);
  const min = Math.min(...known);
  const span = max - min || 1;
  const pts = values.map((v, i) => (v === null ? null : ([(i / (values.length - 1)) * 100, 21 - ((v - min) / span) * 18] as [number, number]))).filter((p): p is [number, number] => p !== null);
  return (
    <svg aria-hidden viewBox="0 0 100 24" preserveAspectRatio="none" className={cx("block overflow-visible", wide ? "h-[30px] w-full" : "ml-auto h-[24px] w-[84px]")}>
      <path d={smoothPath(pts)} fill="none" style={{ stroke: color, strokeOpacity: "calc(0.25 * var(--glow, 1))" }} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d={smoothPath(pts)} fill="none" style={{ stroke: color }} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

// A smooth line through points that never overshoots them (monotone cubic), in the chart's own
// 0-100 space. Shared with ./charts.
export function smoothPath(pts: [number, number][]) {
  if (pts.length < 3) return pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  const n = pts.length;
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) slope.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1));
  const m: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) m.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  m.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / slope[i];
    const b = m[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      m[i] = k * a * slope[i];
      m[i + 1] = k * b * slope[i];
    }
  }
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const dx = (x1 - x0) / 3;
    d += ` C${x0 + dx} ${y0 + m[i] * dx} ${x1 - dx} ${y1 - m[i + 1] * dx} ${x1} ${y1}`;
  }
  return d;
}

// A headline number on a pane of glass: what it is, the figure, how it moved, and its curve. An
// icon and a tone give it a coloured bead and a glow of that colour.
export function StatTile({ label, value, change, lowerIsBetter, versus, hint, spark, kind, icon, tone }: { label: string; value: string; change?: number | null; lowerIsBetter?: boolean; versus?: string; hint?: ReactNode; spark?: (number | null)[]; kind?: Kind; icon?: ReactNode; tone?: Tone }) {
  const color = tone ? TONE[tone] : kind ? KIND[kind].color : TONE.accent;
  return (
    <div className="lg flex min-w-0 flex-col rounded-[22px] p-4" style={tint(tone ? TONE[tone] : kind ? KIND[kind].color : undefined)}>
      <div className="flex items-center gap-2.5">
        {icon ? <IconChip icon={icon} tone={color} size={30} /> : kind ? <PageGlyph kind={kind} size={30} /> : null}
        <p className="line-clamp-2 min-w-0 text-[13px] leading-tight font-medium text-ink-2">{label}</p>
      </div>
      <p className="mt-3 font-display text-[32px] leading-none font-semibold tracking-[-0.025em] text-ink tabular-nums">{value}</p>
      <div className="mt-2.5 flex min-h-[22px] flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] leading-snug text-muted">
        {change !== undefined && change !== null ? <Delta change={change} lowerIsBetter={lowerIsBetter} label={versus} /> : hint}
      </div>
      {spark && <Spark values={spark} color={color} />}
    </div>
  );
}

// Ranked bars, largest first: a name, a bar on one shared baseline, the figure.
export function BarList({ rows, color = "var(--accent)", empty }: { rows: { label: string; value: number; display?: string; note?: string; color?: string }[]; color?: string; empty?: string }) {
  const t = useT();
  const { compact } = numbers(t.lang);
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (!rows.length || max <= 0) return <p className="py-6 text-center text-[13px] text-muted">{empty ?? t("Nothing to show yet.", "Rien à afficher pour l'instant.")}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => {
        const c = r.color ?? color;
        return (
          <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
            <span className="truncate text-[13px] text-ink-2">
              {r.label}
              {r.note && <span className="ml-1.5 text-[12px] text-muted">{r.note}</span>}
            </span>
            <span className="text-[13px] font-semibold text-ink tabular-nums">{r.display ?? compact(r.value)}</span>
            <span className="bar-track col-span-2 h-[8px] rounded-full bg-white/[0.06] shadow-[inset_0_1px_1px_rgba(0,0,0,0.3)]">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${Math.max(2, (r.value / max) * 100)}%`,
                  backgroundColor: c,
                  backgroundImage: "var(--sheen, linear-gradient(180deg, rgba(255,255,255,0.35), rgba(255,255,255,0) 60%))",
                  boxShadow: `0 0 calc(12px * var(--glow, 1)) -2px ${c}`,
                }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// One whole split into parts, with the list beside it carrying the names and the figures.
export function SplitBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const t = useT();
  const { compact, pct } = numbers(t.lang);
  const sum = parts.reduce((s, p) => s + p.value, 0);
  if (sum <= 0) return <p className="py-6 text-center text-[13px] text-muted">{t("Nothing to show yet.", "Rien à afficher pour l'instant.")}</p>;
  return (
    <div>
      <div className="flex h-[12px] gap-[2px] overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${pct(p.value / sum, 0)}`).join(", ")}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.label} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.value / sum) * 100}%`, backgroundColor: p.color, backgroundImage: "var(--sheen, linear-gradient(180deg, rgba(255,255,255,0.32), rgba(255,255,255,0) 65%))" }} />
        ))}
      </div>
      <ul className="mt-4 flex flex-col gap-2">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-[13px]">
            <span aria-hidden className="h-[10px] w-[10px] shrink-0 rounded-[3px]" style={{ background: p.color, boxShadow: `0 0 calc(8px * var(--glow, 1)) -1px ${p.color}` }} />
            <span className="min-w-0 flex-1 truncate text-ink-2">{p.label}</span>
            <span className="text-muted tabular-nums">{compact(p.value)}</span>
            <span className="w-[46px] text-right font-semibold text-ink tabular-nums">{pct(p.value / sum, 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A plain table: the first column is the name, the others are numbers.
export function NumberTable({ head, rows, empty, even }: { head: { label: string; title?: string }[]; rows: { key: string; cells: ReactNode[]; mark?: ReactNode }[]; empty?: string; even?: boolean }) {
  const t = useT();
  if (!rows.length) return <p className="py-6 text-center text-[13px] text-muted">{empty ?? t("Nothing to show yet.", "Rien à afficher pour l'instant.")}</p>;
  return (
    // "relative" keeps the words only a screen reader hears inside the part that scrolls.
    <div className="relative -mx-2 overflow-x-auto px-2">
      <table className={cx("w-full border-separate border-spacing-y-1 text-left text-[13px]", even && "min-w-[520px] table-fixed")}>
        <thead className="text-[11.5px] font-medium tracking-[0.02em] text-muted uppercase">
          <tr>
            {head.map((h, i) => (
              <th key={h.label} scope="col" title={h.title} className={cx("px-3 pt-1 pb-1.5 font-medium whitespace-nowrap", i > 0 && "text-right", even && i === 0 && "w-[38%]")}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="group">
              {r.cells.map((cell, i) => (
                <td
                  key={i}
                  className={cx(
                    "bg-white/[0.03] px-3 py-2.5 transition-colors group-hover:bg-white/[0.06]",
                    i === 0 ? "max-w-[340px] rounded-l-[14px] text-ink" : "text-right text-ink-2 tabular-nums",
                    i === r.cells.length - 1 && "rounded-r-[14px]",
                  )}
                >
                  {i === 0 ? (
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 truncate">{cell}</span>
                      {r.mark}
                    </span>
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Each kind of page's own mark, white on a bead of its colours (Instagram's gradient, Facebook's
// blue...). Drawn here: no picture to load.
const GLYPH_BG: Record<Kind, string> = {
  instagram: "linear-gradient(160deg, #5b51d8 0%, #c13584 45%, #e1306c 68%, #fd8d32 100%)",
  facebook: "linear-gradient(180deg, #4b9cf5, #1f6fde)",
  youtube: "linear-gradient(180deg, #ff4a3d, #d61f14)",
  website: "linear-gradient(180deg, #2fc28d, #138a60)",
  search: "linear-gradient(180deg, #f3b43a, #c98500)",
};

function Glyph({ kind, size }: { kind: Kind; size: number }) {
  if (kind === "instagram")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden>
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
        <circle cx="12" cy="12" r="3.9" />
        <circle cx="17.2" cy="6.8" r="1.15" fill="currentColor" stroke="none" />
      </svg>
    );
  if (kind === "facebook")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
        <path d="M13.6 21v-7.4h2.5l.4-2.9h-2.9V8.9c0-.8.3-1.4 1.4-1.4h1.6V4.9c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.1H8v2.9h2.5V21h3.1Z" />
      </svg>
    );
  if (kind === "youtube")
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
        <path d="M9.5 7.8v8.4l7-4.2-7-4.2Z" />
      </svg>
    );
  const Icon = kind === "website" ? Globe : Search;
  return <Icon size={size} strokeWidth={2.3} aria-hidden />;
}

export function PageGlyph({ kind, size = 22 }: { kind: Kind; size?: number }) {
  return (
    <span aria-hidden className="lg-chip lg-glyph" style={{ ...tint(KIND[kind].color), width: size, height: size, borderRadius: size * 0.3, backgroundImage: `radial-gradient(90% 70% at 30% 0%, rgba(255,255,255,0.4), rgba(255,255,255,0) 60%), ${GLYPH_BG[kind]}` }}>
      <Glyph kind={kind} size={Math.round(size * 0.62)} />
    </span>
  );
}

// A page's name with its mark, as the charts key it.
export function PageName({ kind, name }: { kind: Kind; name?: string }) {
  const t = useT();
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <PageGlyph kind={kind} size={20} />
      <span className="truncate">{name ?? t(KIND[kind].name)}</span>
    </span>
  );
}

export function Panel({ title, note, children, className, icon, tone }: { title: string; note?: ReactNode; children: ReactNode; className?: string; icon?: ReactNode; tone?: Tone }) {
  return (
    <section className={cx("lg pane rounded-[24px] p-5", className)} style={tint(tone ? TONE[tone] : undefined)}>
      <div className="flex items-start gap-3">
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
      <div className="mt-4">{children}</div>
    </section>
  );
}
