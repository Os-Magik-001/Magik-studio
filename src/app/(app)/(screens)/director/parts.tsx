import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import type { Plan, Shot, Take } from "@/lib/director/types";

// The pieces the Director's screens share: the orb that stands for its voice, the small drawing
// of how a shot is framed, and the story's trays that fill up with the takes kept. Used by the
// stage (a client component), so they may read the language with useT().

// The director's presence: still while it waits, breathing while it speaks or checks.
export function Orb({ state }: { state: "idle" | "speaking" | "checking" }) {
  return (
    <span aria-hidden className={cx("director-orb h-[68px] w-[68px] @min-[60rem]:h-24 @min-[60rem]:w-24", state !== "idle" && "director-orb-live")} data-state={state}>
      <span />
    </span>
  );
}

// How to frame the shot, drawn on a phone-shaped frame: where the person or the hands sit, and
// the band kept clear for text when the shot needs one.
export function Framing({ shot, className }: { shot: Pick<Shot, "subject" | "framing" | "textRoom">; className?: string }) {
  const t = useT();
  const named = { close: t("Close shot", "Gros plan"), medium: t("Medium shot", "Plan moyen"), wide: t("Wide shot", "Plan large") }[shot.framing];
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const soft = { ...line, stroke: "rgba(255,255,255,0.16)", strokeWidth: 0.8 } as const;
  const head = shot.framing === "close" ? { r: 15, y: 44 } : shot.framing === "medium" ? { r: 8, y: 34 } : { r: 4, y: 46 };
  return (
    <svg viewBox="0 0 54 96" className={cx("text-accent", className)} role="img" aria-label={named}>
      <rect x={1} y={1} width={52} height={94} rx={7} fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.22)" strokeWidth={1} />
      <path d="M18.3 2V94M35.7 2V94M2 32.3H52M2 63.7H52" {...soft} />
      {shot.textRoom && (
        <>
          <rect x={7} y={7} width={40} height={11} rx={3} fill="rgb(var(--accent-rgb) / 0.14)" stroke="currentColor" strokeWidth={0.8} strokeDasharray="2 2.5" />
          <path d="M14 12.5H40" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" opacity={0.7} />
        </>
      )}
      {shot.subject === "face" || shot.subject === "body" ? (
        <>
          <circle cx={27} cy={head.y} r={head.r} {...line} />
          {shot.framing === "wide" ? <path d={`M27 ${head.y + 4}V68M27 54l-6 7M27 54l6 7M27 68l-5 12M27 68l5 12M10 80H44`} {...line} /> : <path d={`M${27 - head.r * 2.1} 95c0-${head.r * 1.9} ${head.r * 0.9}-${95 - head.y - head.r - 3} ${head.r * 2.1}-${95 - head.y - head.r - 3}s${head.r * 2.1} ${95 - head.y - head.r - 3 - head.r * 1.9} ${head.r * 2.1} ${95 - head.y - head.r - 3}`} {...line} />}
        </>
      ) : (
        <>
          <rect x={18} y={40} width={18} height={22} rx={4} {...line} />
          <path d="M6 70c5-7 10-10 15-11M48 70c-5-7-10-10-15-11" {...line} />
        </>
      )}
    </svg>
  );
}

export const beatOf = (plan: Plan, shot: Shot) => plan.story.beats.find((b) => b.id === shot.beat);

// The story's beats along the bottom, each with a slot per shot: empty, or the take kept.
export function Trays({ plan, kept, current, onPick }: { plan: Plan; kept: Map<string, Take>; current?: string | null; onPick?: (shotId: string) => void }) {
  const t = useT();
  return (
    // A story's three beats sit side by side; a script's scenes and b-roll get more room each.
    <div className={cx("grid gap-2.5", plan.story.beats.length >= 3 ? "@min-[44rem]:grid-cols-3" : plan.story.beats.length === 2 ? "@min-[44rem]:grid-cols-2" : "")}>
      {plan.story.beats.map((beat) => {
        const shots = plan.shots.filter((s) => s.beat === beat.id);
        const done = shots.filter((s) => kept.has(s.id)).length;
        return (
          <div key={beat.id} className="flex items-center gap-3 rounded-[16px] bg-white/[0.045] px-3.5 py-2.5">
            <span className="w-[82px] shrink-0 text-[11px] font-semibold tracking-[0.08em] text-ink-2 uppercase">{beat.name}</span>
            <span className="flex flex-1 flex-wrap gap-1.5">
              {shots.map((s) => {
                const take = kept.get(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onPick?.(s.id)}
                    disabled={!onPick}
                    title={s.title}
                    aria-label={`${s.title}${take ? t(": kept", " : gardé") : t(": to film", " : à filmer")}`}
                    aria-current={current === s.id ? "true" : undefined}
                    className={cx("h-[42px] w-[26px] shrink-0 overflow-hidden rounded-[6px] bg-white/[0.06] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]", current === s.id && "shadow-[inset_0_0_0_1.5px_var(--accent)]")}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {take?.thumb && <img src={take.thumb} alt="" className="h-full w-full object-cover" />}
                  </button>
                );
              })}
            </span>
            <span className="text-[12px] text-muted tabular-nums">
              {done}/{shots.length}
            </span>
          </div>
        );
      })}
    </div>
  );
}
