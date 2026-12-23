"use client";

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { AudioLines, Film, Shapes, Type, ZoomIn } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import type { EditorNote, EditorVersion } from "@/lib/editor-data";
import type { LaneId, TimelineItem } from "@/lib/edit-timeline";
import type { Player } from "./player";
import { useMadeStrip, type Strip } from "./strip";

// The cut laid out on tracks, like any editing software: text and graphics over the filmstrip,
// the sound under it, the notes on the ruler. Press or drag anywhere to move the playhead;
// press a block to talk about it.

const ROW = { shots: 48, text: 24, graphics: 24, sound: 34 } as const;
const TINT: Record<LaneId, string> = { shots: "#8e8e93", text: "#e24d8b", graphics: "#8f6bff", sound: "#2fb67c" };

type Props = {
  version: EditorVersion;
  notes: EditorNote[];
  player: Player;
  fps: number;
  duration: number;
  playing: boolean;
  aspect: number;
  videoUrl: string | null;
  selected: string | null;
  onSeek: (frame: number) => void;
  onSelect: (item: TimelineItem | null) => void;
  // The play controls, on the panel's top bar.
  children: ReactNode;
};

export function Timeline({ version, notes, player, fps, duration, playing, aspect, videoUrl, selected, onSeek, onSelect, children }: Props) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const width = Math.max(1, room * zoom);
  const perSecond = duration > 0 ? width / duration : 0;
  const timeline = version.timeline;
  const saved = version.preview?.strip && version.stripUrl ? { ...version.preview.strip, url: version.stripUrl } : null;
  const made = useMadeStrip(saved ? null : videoUrl, duration, aspect);
  const strip: Strip | null = saved ?? made;

  // Zooming keeps the playhead where it is on screen.
  const rezoom = (next: number) => {
    const el = scroller.current;
    const at = duration > 0 ? player.get() / fps / duration : 0;
    const from = el ? at * width - el.scrollLeft : 0;
    setZoom(next);
    requestAnimationFrame(() => {
      if (el) el.scrollLeft = at * room * next - from;
    });
  };

  const frameAt = (clientX: number) => {
    const box = track.current?.getBoundingClientRect();
    return box && perSecond ? Math.floor(((clientX - box.left) / perSecond) * fps) : 0;
  };
  const press = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-item]")?.dataset.item;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(timeline?.items.find((i) => i.id === id) ?? null);
    onSeek(frameAt(e.clientX));
  };
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) onSeek(frameAt(e.clientX));
  };

  const lanes = (["text", "graphics", "shots", "sound"] as const).filter((l) => l === "shots" || l === "sound" || (timeline?.rows[l] ?? 0) > 0);
  const label: Record<LaneId, string> = { shots: t("Picture", "Image"), text: t("Text", "Texte"), graphics: t("Graphics", "Graphiques"), sound: t("Sound", "Son") };
  const Icon = { shots: Film, text: Type, graphics: Shapes, sound: AudioLines };
  const laneHeight = (l: LaneId) => (l === "shots" || l === "sound" ? ROW[l] : Math.max(1, timeline?.rows[l] ?? 1) * ROW[l]);

  return (
    <div className="lg min-w-0 overflow-hidden rounded-[20px] @min-[60rem]:col-start-1 @min-[60rem]:row-start-3">
      <div className="flex items-center gap-3 border-b border-white/[0.07] px-3 py-1.5">
        {children}
        <label className="ml-auto hidden items-center gap-1.5 text-muted @min-[40rem]:flex" title={t("Zoom the timeline", "Zoom de la ligne de temps")}>
          <ZoomIn size={14} aria-hidden />
          <input type="range" min={1} max={10} step={0.25} value={zoom} onChange={(e) => rezoom(Number(e.target.value))} aria-label={t("Zoom the timeline", "Zoom de la ligne de temps")} className="h-1 w-20 cursor-pointer accent-[var(--accent)]" />
        </label>
      </div>
      <div className="flex max-h-[232px] overflow-y-auto">
        <div className="flex w-10 shrink-0 flex-col items-center gap-1.5 pt-[34px] pb-3" aria-hidden>
          {lanes.map((l) => (
            <span key={l} title={label[l]} className="flex items-center text-muted" style={{ height: laneHeight(l) }}>
              {(() => {
                const I = Icon[l];
                return <I size={14} />;
              })()}
            </span>
          ))}
        </div>
        <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden pr-3 [scrollbar-width:thin]">
          <div
            ref={track}
            onPointerDown={press}
            onPointerMove={drag}
            className="relative flex cursor-default touch-pan-x flex-col gap-1.5 pt-[34px] pb-3 select-none"
            style={{ width }}
            role="group"
            aria-label={t("Timeline", "Ligne de temps")}
          >
            <Ruler duration={duration} perSecond={perSecond} />
            {notes.map((n) =>
              n.atMs === null || !perSecond ? null : (
                <button
                  key={n.id}
                  type="button"
                  title={n.body}
                  aria-label={t(`Note: ${n.body}`, `Note : ${n.body}`)}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onSeek(Math.round((n.atMs! / 1000) * fps))}
                  className="absolute top-[17px] z-20 -ml-[6px] size-3 rounded-full rounded-bl-[2px] bg-accent shadow-[0_0_0_2px_rgba(20,20,22,0.9),0_2px_6px_rgba(0,0,0,0.5)] transition-transform hover:scale-125"
                  style={{ left: (n.atMs / 1000) * perSecond }}
                />
              ),
            )}
            {lanes.map((l) => (
              <div key={l} className="relative" style={{ height: laneHeight(l) }}>
                {l === "shots" && <Filmstrip strip={strip} width={width} duration={duration} />}
                {l === "sound" && <Wave peaks={version.preview?.peaks ?? []} />}
                <Blocks items={timeline?.items ?? NONE} lane={l} perSecond={perSecond} selected={selected} />
              </div>
            ))}
            <Playhead player={player} fps={fps} perSecond={perSecond} scroller={scroller} follow={playing} />
          </div>
        </div>
      </div>
    </div>
  );
}

const NONE: TimelineItem[] = [];

const Ruler = memo(function Ruler({ duration, perSecond }: { duration: number; perSecond: number }) {
  // A labelled mark at least every 56 px.
  const every = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * perSecond >= 56) ?? 600;
  const marks = perSecond > 0 ? Array.from({ length: Math.floor(duration / every) + 1 }, (_, i) => i * every) : [];
  return (
    <div className="absolute inset-x-0 top-0 h-[30px] cursor-ew-resize" aria-hidden>
      {marks.map((s) => (
        <span key={s} className="absolute top-2 flex h-5 items-start border-l border-white/15 pl-1 font-mono text-[10px] leading-none text-muted" style={{ left: s * perSecond }}>
          {Math.floor(s / 60)}:{String(Math.floor(s % 60)).padStart(2, "0")}
          {s % 1 ? ".5" : ""}
        </span>
      ))}
    </div>
  );
});

const Filmstrip = memo(function Filmstrip({ strip, width, duration }: { strip: Strip | null; width: number; duration: number }) {
  if (!strip) return <div className="absolute inset-0 animate-pulse rounded-[9px] bg-white/[0.05]" />;
  const h = ROW.shots;
  const w = (h * strip.w) / strip.h;
  const cells = Math.min(400, Math.ceil(width / w));
  const rows = Math.ceil(strip.count / strip.cols);
  return (
    <div className="absolute inset-0 flex overflow-hidden rounded-[9px] bg-black" aria-hidden>
      {Array.from({ length: cells }, (_, i) => {
        const at = Math.min(strip.count - 1, Math.max(0, Math.round((((i + 0.5) * w) / width) * duration / strip.every - 0.5)));
        return (
          <span
            key={i}
            className="h-full shrink-0"
            style={{
              width: w,
              backgroundImage: `url("${strip.url}")`,
              backgroundSize: `${strip.cols * w}px ${rows * h}px`,
              backgroundPosition: `-${(at % strip.cols) * w}px -${Math.floor(at / strip.cols) * h}px`,
            }}
          />
        );
      })}
    </div>
  );
});

const Wave = memo(function Wave({ peaks }: { peaks: number[] }) {
  if (!peaks.length) return <div className="absolute inset-0 rounded-[9px] bg-white/[0.04]" />;
  const top = peaks.map((p, i) => `${i} ${50 - Math.max(1, p / 2)}`).join("L");
  const bottom = peaks.map((p, i) => `${i} ${50 + Math.max(1, p / 2)}`).reverse().join("L");
  return (
    <div className="absolute inset-0 overflow-hidden rounded-[9px] bg-[#2fb67c]/[0.09]" aria-hidden>
      <svg viewBox={`0 0 ${Math.max(1, peaks.length - 1)} 100`} preserveAspectRatio="none" className="h-full w-full">
        <path d={`M${top}L${bottom}Z`} fill="#2fb67c" fillOpacity={0.55} />
      </svg>
    </div>
  );
});

const Blocks = memo(function Blocks({ items, lane, perSecond, selected }: { items: TimelineItem[]; lane: LaneId; perSecond: number; selected: string | null }) {
  const t = useT();
  const mine = useMemo(() => items.filter((i) => i.lane === lane), [items, lane]);
  return mine.map((i) => {
    const name = [t(i.kind), i.text].filter(Boolean).join(" · ");
    const on = i.id === selected;
    const style = { left: i.start * perSecond, "--tint": TINT[lane] } as CSSProperties;
    if (i.point)
      return <span key={i.id} data-item={i.id} title={name} className={cx("absolute top-1/2 -ml-[5px] size-2.5 -translate-y-1/2 rotate-45 rounded-[2.5px] transition-transform hover:scale-125", on ? "bg-white shadow-[0_0_0_2px_var(--accent)]" : "bg-[#ffd479] shadow-[0_0_0_1.5px_rgba(0,0,0,0.5)]")} style={style} />;
    const width = Math.max(4, (i.end - i.start) * perSecond - 1.5);
    if (lane === "shots")
      return (
        <span key={i.id} data-item={i.id} title={name} className={cx("absolute inset-y-0 rounded-[9px] transition-shadow", on ? "z-10 shadow-[inset_0_0_0_2px_var(--accent)]" : "shadow-[inset_0_0_0_1px_rgba(255,255,255,0.32)] hover:shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.75)]")} style={{ ...style, width }}>
          {width > 30 && <span className="pointer-events-none absolute top-1 left-1 rounded-[5px] bg-black/60 px-1.5 py-0.5 text-[10px] leading-none font-medium text-white/90">{i.id === "end-card" ? t(i.kind) : Number(i.id.slice(5)) + 1}</span>}
        </span>
      );
    if (lane === "sound")
      return (
        <span key={i.id} data-item={i.id} title={name} className={cx("absolute bottom-0 h-3.5 overflow-hidden rounded-[5px] px-1.5 text-[9.5px] leading-[14px] whitespace-nowrap text-white", on ? "bg-accent" : "bg-[#2fb67c]/60 hover:bg-[#2fb67c]/85")} style={{ ...style, width }}>
          {t(i.kind)}
        </span>
      );
    return (
      <span
        key={i.id}
        data-item={i.id}
        title={name}
        className={cx(
          "absolute flex h-[21px] items-center overflow-hidden rounded-[7px] px-1.5 text-[11px] font-medium whitespace-nowrap text-white transition-[filter,box-shadow]",
          on ? "z-10 shadow-[0_0_0_2px_var(--accent)]" : "shadow-[inset_0_1px_0_rgba(255,255,255,0.28),inset_0_0_0_0.5px_rgba(255,255,255,0.16)] hover:brightness-125",
        )}
        style={{ ...style, width, top: i.row * ROW[lane], background: "color-mix(in srgb, var(--tint) 62%, #17181b)" }}
      >
        {width > 26 && <span className="truncate">{i.text || t(i.kind)}</span>}
      </span>
    );
  });
});

function Playhead({ player, fps, perSecond, scroller, follow }: { player: Player; fps: number; perSecond: number; scroller: React.RefObject<HTMLDivElement | null>; follow: boolean }) {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const place = () => {
      const x = (player.get() / fps) * perSecond;
      if (line.current) line.current.style.transform = `translateX(${x}px)`;
      const el = scroller.current;
      if (!el || el.scrollWidth <= el.clientWidth) return;
      const seen = x - el.scrollLeft;
      if (follow && (seen > el.clientWidth - 40 || seen < 0)) el.scrollTo({ left: x - 60 });
      else if (!follow && (seen < 0 || seen > el.clientWidth)) el.scrollTo({ left: x - el.clientWidth / 2 });
    };
    place();
    return player.subscribe(place);
  }, [player, fps, perSecond, scroller, follow]);
  return (
    <div ref={line} className="pointer-events-none absolute inset-y-0 left-0 z-20 w-0" aria-hidden>
      <span className="absolute top-1.5 -left-[6px] h-3.5 w-3 rounded-[4px] rounded-b-[6px] bg-white shadow-[0_2px_6px_rgba(0,0,0,0.6)]" />
      <span className="absolute top-3 bottom-1 -left-[0.75px] w-[1.5px] bg-white shadow-[0_0_6px_rgba(0,0,0,0.8)]" />
    </div>
  );
}
