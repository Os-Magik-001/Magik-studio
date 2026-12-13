"use client";

import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { numbers } from "@/lib/analytics/format";
import { KIND, type Kind } from "@/lib/analytics/types";

// The Analytics app's figures that need no pointer: number tiles, ranked bars, split bars and
// plain tables. (The charts that answer the pointer are in ./charts.) Client components so they
// read the language themselves; they are also drawn by the server's pages.

// How a number moved against the period before. Green when it moved the good way.
export function Delta({ change, lowerIsBetter, label }: { change: number | null; lowerIsBetter?: boolean; label?: string }) {
  const t = useT();
  if (change === null) return null;
  const { pct } = numbers(t.lang);
  const flat = Math.abs(change) < 0.005;
  const good = flat ? null : change > 0 !== !!lowerIsBetter;
  const Icon = change >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cx("inline-flex items-center gap-0.5 text-[12.5px] font-medium tabular-nums", good === null ? "text-muted" : good ? "text-success" : "text-danger")}>
      {!flat && <Icon size={14} aria-hidden />}
      {!flat && <span className="sr-only">{change >= 0 ? t("up", "en hausse") : t("down", "en baisse")}</span>}
      {flat ? t("No change", "Stable") : pct(Math.abs(change))}
      {label && <span className="ml-1 font-normal text-muted">{label}</span>}
    </span>
  );
}

// A small line under a tile: the shape of the period, nothing to read off.
function Spark({ values }: { values: (number | null)[] }) {
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 3) return null;
  const max = Math.max(...known);
  const min = Math.min(...known);
  const span = max - min || 1;
  const points = values
    .map((v, i) => (v === null ? null : `${(i / (values.length - 1)) * 100},${26 - ((v - min) / span) * 22}`))
    .filter(Boolean)
    .join(" ");
  return (
    <svg aria-hidden viewBox="0 0 100 28" preserveAspectRatio="none" className="mt-3 h-[28px] w-full">
      <polyline points={points} fill="none" stroke="var(--accent)" strokeOpacity={0.85} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function StatTile({ label, value, change, lowerIsBetter, versus, hint, spark, kind }: { label: string; value: string; change?: number | null; lowerIsBetter?: boolean; versus?: string; hint?: ReactNode; spark?: (number | null)[]; kind?: Kind }) {
  return (
    <div className="frost flex min-w-0 flex-col rounded-[20px] p-4">
      <p className="flex items-center gap-1.5 text-[13px] text-muted">
        {kind && <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: KIND[kind].color }} />}
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-2 font-display text-[30px] leading-none font-semibold tracking-[-0.02em] text-ink">{value}</p>
      <div className="mt-2 flex min-h-[18px] flex-wrap items-baseline gap-x-1.5 text-[12.5px] leading-snug text-muted">
        {change !== undefined && change !== null ? (
          <>
            <Delta change={change} lowerIsBetter={lowerIsBetter} />
            {versus && <span>{versus}</span>}
          </>
        ) : (
          hint
        )}
      </div>
      {spark && <Spark values={spark} />}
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
    <ul className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
          <span className="truncate text-[13px] text-ink-2">
            {r.label}
            {r.note && <span className="ml-1.5 text-[12px] text-muted">{r.note}</span>}
          </span>
          <span className="text-[13px] font-medium text-ink tabular-nums">{r.display ?? compact(r.value)}</span>
          <span className="col-span-2 h-[6px] rounded-full bg-white/[0.06]">
            <span className="block h-full rounded-full" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: r.color ?? color }} />
          </span>
        </li>
      ))}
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
      <div className="flex h-[8px] gap-[2px] overflow-hidden rounded-full" role="img" aria-label={parts.map((p) => `${p.label} ${pct(p.value / sum, 0)}`).join(", ")}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.label} className="h-full rounded-full" style={{ width: `${(p.value / sum) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-[13px]">
            <span aria-hidden className="h-[8px] w-[8px] shrink-0 rounded-[3px]" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate text-ink-2">{p.label}</span>
            <span className="text-muted tabular-nums">{compact(p.value)}</span>
            <span className="w-[42px] text-right font-medium text-ink tabular-nums">{pct(p.value / sum, 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A plain table: the first column is the name, the others are numbers.
export function NumberTable({ head, rows, empty }: { head: { label: string; title?: string }[]; rows: { key: string; cells: ReactNode[]; mark?: ReactNode }[]; empty?: string }) {
  const t = useT();
  if (!rows.length) return <p className="py-6 text-center text-[13px] text-muted">{empty ?? t("Nothing to show yet.", "Rien à afficher pour l'instant.")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px]">
        <thead className="text-[12px] text-muted">
          <tr className="border-b border-white/[0.07]">
            {head.map((h, i) => (
              <th key={h.label} scope="col" title={h.title} className={cx("px-2.5 py-2.5 font-medium whitespace-nowrap", i > 0 && "text-right")}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-white/[0.045] last:border-0">
              {r.cells.map((cell, i) => (
                <td key={i} className={cx("px-2.5 py-2", i === 0 ? "max-w-[320px] text-ink" : "text-right text-ink-2 tabular-nums")}>
                  {i === 0 ? (
                    <span className="flex items-center gap-2">
                      <span className="truncate">{cell}</span>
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

// A page's name with its colour dot, as the charts key it.
export function PageName({ kind, name }: { kind: Kind; name?: string }) {
  const t = useT();
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span aria-hidden className="h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: KIND[kind].color }} />
      <span className="truncate">{name ?? t(KIND[kind].name)}</span>
    </span>
  );
}

export function Panel({ title, note, children, className }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("frost rounded-[20px] p-5", className)}>
      <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
      {note && <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}
