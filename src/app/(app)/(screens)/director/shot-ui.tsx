import { Anchor, ArrowDownToLine, ChevronsDown, ChevronsUp, Eye, Footprints, Hand, Mountain, MoveHorizontal, MoveVertical, Orbit, Package, User, ZoomIn, ZoomOut, type LucideIcon } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { ANGLE_NAME, FOCUS_NAME, MOVE_NAME, PROP_NAME, SIZES, SIZE_NAME, SIZE_SHORT, SIZE_SHORT_EN, cutOf, sizeSteps, type Size, type Spec } from "@/lib/director/grammar";
import type { Aspect } from "@/lib/director/types";

// The shot in film grammar, drawn rather than written: the sizes from the tightest to the widest
// with the script's one lit (and, on the live camera, a dot where the picture is now), the angle,
// the camera's move, what the shot is of; and a ghost of where the person or the thing sits.

const ANGLE_ICON: Record<Spec["angle"], LucideIcon> = { eye: Eye, high: ChevronsDown, low: ChevronsUp, top: ArrowDownToLine };
const MOVE_ICON: Record<Spec["move"], LucideIcon> = { static: Anchor, pan: MoveHorizontal, tilt: MoveVertical, push: ZoomIn, pull: ZoomOut, follow: Footprints, orbit: Orbit, handheld: Hand };
const FOCUS_ICON: Record<Spec["focus"], LucideIcon> = { person: User, hands: Hand, object: Package, place: Mountain };

export function SizeLadder({ asked, seen, className }: { asked: Size; seen?: Size | null; className?: string }) {
  const t = useT();
  const short = t.lang === "fr" ? SIZE_SHORT : SIZE_SHORT_EN;
  const near = seen ? Math.abs(sizeSteps(asked, seen)) <= 1 : false;
  return (
    <ol className={cx("flex shrink-0 items-center gap-[3px]", className)} aria-label={t(`Shot size: ${SIZE_NAME[asked].en}${seen ? `, now ${SIZE_NAME[seen].en}` : ""}`, `Valeur de plan : ${SIZE_NAME[asked].fr}${seen ? `, en ce moment ${SIZE_NAME[seen].fr}` : ""}`)}>
      {SIZES.map((s) => (
        <li
          key={s}
          title={t(SIZE_NAME[s])}
          className={cx(
            "relative flex h-[22px] min-w-[29px] items-center justify-center rounded-[7px] px-1 text-[9.5px] font-bold tracking-[0.02em] tabular-nums transition-colors",
            s === asked ? "bg-white text-black" : "bg-white/[0.09] text-white/50",
            s === seen && s !== asked && (near ? "shadow-[inset_0_0_0_1.5px_var(--color-success)]" : "shadow-[inset_0_0_0_1.5px_var(--color-warning)]"),
          )}
        >
          {short[s]}
          {s === seen && <span aria-hidden className={cx("absolute -bottom-[5px] left-1/2 h-[5px] w-[5px] -translate-x-1/2 rounded-full", near ? "bg-success" : "bg-warning")} />}
        </li>
      ))}
    </ol>
  );
}

// The angle, the move, what the shot is of: only what differs from the plain default is shown on
// the camera (`compact`); the shot card shows them all.
export function ShotChips({ spec, compact = false }: { spec: Spec; compact?: boolean }) {
  const t = useT();
  const chips: { key: string; icon: LucideIcon; label: string }[] = [];
  const FocusIcon = FOCUS_ICON[spec.focus];
  if (!compact) chips.push({ key: "focus", icon: FocusIcon, label: t(FOCUS_NAME[spec.focus]) });
  if (!compact || spec.angle !== "eye") chips.push({ key: "angle", icon: ANGLE_ICON[spec.angle], label: t(ANGLE_NAME[spec.angle]) });
  if (!compact || spec.move !== "static") chips.push({ key: "move", icon: MOVE_ICON[spec.move], label: t(MOVE_NAME[spec.move]) });
  for (const p of spec.props.slice(0, compact ? 1 : 2)) if (PROP_NAME[p.id]) chips.push({ key: p.id, icon: Package, label: t(PROP_NAME[p.id]).replace(/^(the |la |le |les |l')/i, "") });
  if (!chips.length) return null;
  return (
    <ul className={cx("flex items-center gap-1.5", compact ? "shrink-0 flex-nowrap" : "flex-wrap")}>
      {chips.map((c) => (
        <li key={c.key} className={cx("inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.09] font-medium whitespace-nowrap", compact ? "h-[22px] px-2 text-[11px]" : "h-7 px-2.5 text-[12.5px]")}>
          <c.icon size={compact ? 12 : 14} aria-hidden className="opacity-80" />
          {c.label}
        </li>
      ))}
    </ul>
  );
}

// How many head-heights tall the frame is, for each size (where the frame cuts the body).
const HEADS: Record<Size, number> = { ecu: 1.3, cu: 2, mcu: 3, ms: 4.5, mws: 6, ws: 8.6, ews: 18 };
const BOX: Record<Size, number> = { ecu: 0.9, cu: 0.72, mcu: 0.52, ms: 0.4, mws: 0.34, ws: 0.3, ews: 0.25 };

// A ghost of the framing the script asks for, to line the picture up with: the person's outline
// at the right size (room left above the head for text when the shot needs it), the hands' or the
// thing's place, a plate seen from above, a horizon for a place.
export function FrameGuide({ spec, aspect, textRoom, className, tone = "white" }: { spec: Spec; aspect: Aspect; textRoom: boolean; className?: string; tone?: "white" | "accent" }) {
  const [W, H] = aspect === "16:9" ? [160, 90] : aspect === "1:1" ? [100, 100] : [90, 160];
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.2, strokeDasharray: tone === "white" ? "3 2.4" : undefined, strokeLinecap: "round", strokeLinejoin: "round", vectorEffect: "non-scaling-stroke" } as const;
  const color = tone === "white" ? "text-white/70" : "text-accent";
  let shape: React.ReactNode = null;
  if (spec.focus === "person") {
    const hh = H / HEADS[spec.size];
    const top = spec.size === "ecu" ? -hh * 0.18 : H * (textRoom ? 0.15 : 0.06);
    const cxm = W / 2;
    const rx = hh * 0.37;
    const neck = top + hh * 1.02;
    const sh = top + hh * 1.45;
    const sw = hh * 1.1;
    const full = spec.size === "ws" || spec.size === "ews";
    const hip = top + hh * 3.7;
    const feet = top + hh * 7.7;
    shape = (
      <>
        <ellipse cx={cxm} cy={top + hh * 0.5} rx={rx} ry={hh * 0.5} {...line} />
        {full ? (
          <path d={`M${cxm - hh * 0.16} ${neck}V${sh - hh * 0.15}Q${cxm - sw * 0.3} ${sh - hh * 0.12} ${cxm - sw * 0.82} ${sh}L${cxm - sw * 0.7} ${hip}L${cxm - sw * 0.45} ${feet}M${cxm + hh * 0.16} ${neck}V${sh - hh * 0.15}Q${cxm + sw * 0.3} ${sh - hh * 0.12} ${cxm + sw * 0.82} ${sh}L${cxm + sw * 0.7} ${hip}L${cxm + sw * 0.45} ${feet}M${cxm} ${hip + hh * 0.4}L${cxm} ${feet}`} {...line} />
        ) : (
          <path d={`M${cxm - hh * 0.16} ${neck}V${sh - hh * 0.15}Q${cxm - sw * 0.35} ${sh - hh * 0.12} ${cxm - sw} ${sh + hh * 0.18}L${cxm - sw * 1.08} ${H + 2}M${cxm + hh * 0.16} ${neck}V${sh - hh * 0.15}Q${cxm + sw * 0.35} ${sh - hh * 0.12} ${cxm + sw} ${sh + hh * 0.18}L${cxm + sw * 1.08} ${H + 2}`} {...line} />
        )}
      </>
    );
  } else if (spec.focus === "place") {
    shape = <path d={`M${W * 0.04} ${H * 0.64}H${W * 0.96}`} {...line} />;
  } else if (spec.angle === "top") {
    const r = Math.min(W, H) * BOX[spec.size] * 0.5;
    shape = (
      <>
        <circle cx={W / 2} cy={H / 2} r={r} {...line} />
        <circle cx={W / 2} cy={H / 2} r={r * 0.55} {...line} opacity={0.6} />
      </>
    );
  } else {
    const bw = W * Math.min(0.92, BOX[spec.size] * 1.25);
    const bh = Math.min(H * 0.8, bw * (spec.focus === "hands" ? 0.62 : 0.9));
    shape = (
      <>
        <rect x={(W - bw) / 2} y={(H - bh) / 2 + H * 0.04} width={bw} height={bh} rx={Math.min(bw, bh) * 0.12} {...line} />
        <path d={`M${W / 2 - 3} ${H / 2 + H * 0.04}h6M${W / 2} ${H / 2 + H * 0.04 - 3}v6`} {...line} strokeDasharray={undefined} />
      </>
    );
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={cx(color, className)} aria-hidden>
      {shape}
    </svg>
  );
}

// The shot on its card: a phone-shaped frame with the ghost in it, and what it is in words.
export function ShotSketch({ spec, aspect, textRoom, className }: { spec: Spec; aspect: Aspect; textRoom: boolean; className?: string }) {
  const t = useT();
  return (
    <div className={cx("flex flex-col items-center gap-1.5", className)}>
      <div className="relative w-full overflow-hidden rounded-[10px] bg-white/[0.04] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]" style={{ aspectRatio: aspect.replace(":", " / ") }}>
        {textRoom && <span aria-hidden className="absolute inset-x-[10%] top-[4%] h-[8%] rounded-[3px] border border-dashed border-accent/70 bg-accent/10" />}
        <FrameGuide spec={spec} aspect={aspect} textRoom={textRoom} tone="accent" className="absolute inset-0 h-full w-full" />
      </div>
      <p className="text-center text-[11.5px] leading-tight font-semibold text-ink">{t(SIZE_NAME[spec.size])}</p>
      <p className="text-center text-[11px] leading-tight text-muted">{cutOf(spec, t.lang)}</p>
    </div>
  );
}
