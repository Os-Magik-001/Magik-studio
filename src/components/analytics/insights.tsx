"use client";

import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { CircleUserRound, Eye, Heart, MousePointerClick, UserPlus, Users } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { Columns, LineChart, NumbersTable, TableToggle, type Series } from "@/components/analytics/charts";
import { Delta, IconChip } from "@/components/analytics/figures";
import { numbers } from "@/lib/analytics/format";
import { HEADLINE, type Headline, type HeadlineKey } from "@/lib/analytics/headline";
import { TONE, type Tone } from "@/lib/analytics/tones";

// The headline numbers of a period, each one a button that brings its curve below: the way
// Instagram's own insights are read. Used in Analytics and on the studio's desktop.

export type BoardMetric = {
  key: string;
  label: string;
  // Drawn (`<Eye />`): a server page can't hand over the icon itself.
  icon: ReactNode;
  tone: Tone;
  value: number | null;
  // How it moved, as a share; or, for followers, how many came.
  change?: number | null;
  gained?: number | null;
  hint?: string;
  // line: a number a day. level: a count that goes up and down (followers). net: gained and lost.
  form: "line" | "level" | "net";
  series: Series[];
};

export function MetricBoard({ metrics, labels, height = 250, describe, versus, table, tight, empty }: { metrics: BoardMetric[]; labels: string[]; height?: number; describe: string; versus?: string; table?: boolean; tight?: boolean; empty?: string | null }) {
  const t = useT();
  const id = useId();
  const { compact, full } = numbers(t.lang);
  const [key, setKey] = useState(metrics[0]?.key);
  const [asTable, setAsTable] = useState(false);
  const on = metrics.find((m) => m.key === key) ?? metrics[0];
  if (!on) return null;
  const drawn = on.series.some((s) => s.values.some((v) => v !== null));
  const net = on.series[0]?.values ?? [];
  // Three side by side on a phone: the words and the figures need the room.
  const snug = metrics.length === 3;
  return (
    <div>
      <div role="tablist" aria-label={t("Numbers", "Chiffres")} className={cx("grid grid-cols-2 gap-2", metrics.length >= 6 ? "@min-[38rem]:grid-cols-3 @min-[66rem]:grid-cols-6" : metrics.length === 5 ? "@min-[38rem]:grid-cols-3 @min-[56rem]:grid-cols-5" : metrics.length === 3 ? "grid-cols-3" : "@min-[34rem]:grid-cols-4")}>
        {metrics.map((m) => {
          const active = m.key === on.key;
          return (
            <button
              key={m.key}
              type="button"
              role="tab"
              id={`${id}-${m.key}`}
              aria-selected={active}
              aria-controls={`${id}-chart`}
              title={m.hint}
              onClick={() => setKey(m.key)}
              className={cx(
                "relative min-w-0 overflow-hidden rounded-[18px] text-left transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-accent",
                tight ? "px-3 py-2.5" : snug ? "px-2.5 py-3 @min-[34rem]:px-3.5" : "px-3.5 py-3",
                active ? "metric-on" : "lg-row hover:bg-white/[0.07]",
              )}
              style={{ "--tint": TONE[m.tone] } as CSSProperties}
            >
              <span className="flex items-center gap-2">
                <span className={cx("flex", snug && "@max-[34rem]:hidden")}>
                  <IconChip icon={m.icon} tone={m.tone} size={tight ? 20 : 24} />
                </span>
                <span className={cx("min-w-0 truncate text-[12.5px] font-medium", active ? "text-ink" : "text-ink-2")}>{m.label}</span>
              </span>
              <span className={cx("mt-2 block font-display leading-none font-semibold tracking-[-0.025em] text-ink tabular-nums", tight ? "text-[23px]" : snug ? "text-[21px] @min-[34rem]:text-[28px]" : "text-[28px]")}>{m.value === null ? "·" : compact(m.value)}</span>
              <span className="mt-2 flex h-[22px] items-center text-[12px] text-muted">
                {m.gained != null ? (
                  <span className={cx("lg-delta !px-2", m.gained > 0 ? "bg-success-soft text-success" : m.gained < 0 ? "bg-danger-soft text-danger" : "bg-white/[0.07] text-muted")}>
                    {m.gained >= 0 ? "+" : "−"}
                    {full(Math.abs(m.gained))}
                  </span>
                ) : m.change != null ? (
                  <Delta change={m.change} />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      <div id={`${id}-chart`} role="tabpanel" aria-labelledby={`${id}-${on.key}`} className={cx("empty:hidden", tight ? "mt-3" : "mt-5")}>
        {(versus || table) && (
          <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
            <p className="text-[12.5px] text-muted">{on.gained != null || on.change != null ? versus : on.hint}</p>
            {table && drawn && <TableToggle on={asTable} onToggle={() => setAsTable((v) => !v)} />}
          </div>
        )}
        {!drawn ? (
          empty !== null && (
            <p className="flex items-center justify-center text-center text-[13px] text-muted" style={{ height }}>
              {empty ?? t("The curve appears in a few days.", "La courbe apparaît dans quelques jours.")}
            </p>
          )
        ) : table && asTable ? (
          <NumbersTable table={{ head: [t("Day", "Jour"), ...on.series.map((s) => s.name)], rows: labels.map((day, i) => [day, ...on.series.map((s) => s.values[i] ?? "·")]) }} />
        ) : on.form === "net" ? (
          <Columns key={on.key} labels={labels} values={net.map((v) => v ?? 0)} faint={net.map((v) => v === null)} color={TONE.aqua} down={TONE.red} height={height} legend={tight ? undefined : [{ name: t("Gained", "Gagnés"), color: TONE.aqua }, { name: t("Lost", "Perdus"), color: TONE.red }]} describe={`${on.label}. ${describe}`} />
        ) : (
          <LineChart key={on.key} labels={labels} series={on.series} height={height} level={on.form === "level"} describe={`${on.label}. ${describe}`} />
        )}
      </div>
    </div>
  );
}

const ICON: Record<HeadlineKey, ReactNode> = {
  views: <Eye />,
  reach: <Users />,
  interactions: <Heart />,
  followers: <UserPlus />,
  profile_visits: <CircleUserRound />,
  link_clicks: <MousePointerClick />,
};

// The board fed with a period's headline numbers. `names`: each page's name and colour, for the
// curves drawn apart.
export function HeadlineBoard({ headlines, names = {}, ...board }: { headlines: Headline[]; names?: Record<string, { name: string; color: string }> } & Omit<Parameters<typeof MetricBoard>[0], "metrics">) {
  const t = useT();
  return (
    <MetricBoard
      {...board}
      metrics={headlines.map((h) => {
        const look = HEADLINE[h.key];
        return {
          key: h.key,
          label: t(look.label),
          icon: ICON[h.key],
          tone: look.tone,
          value: h.value,
          change: h.change,
          gained: h.gained,
          hint: look.hint && t(look.hint),
          form: h.form,
          series: h.lines.map((line) => ({ name: (line.page && names[line.page]?.name) || t(look.label), color: (line.page && names[line.page]?.color) || TONE[look.tone], values: line.values })),
        };
      })}
    />
  );
}
