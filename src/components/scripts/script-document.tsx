import type { ReactNode } from "react";
import { Clapperboard, Clock, Eye, Film, Mic } from "lucide-react";
import type { ScriptBeat, ShootPlan } from "@/lib/agent-types";
import { speakerLines } from "@/lib/script-view";
import { ShootPlanView } from "@/components/agents/views";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";

// A script as everyone reads it (the studio, the editor, the videographer and the client): the
// beats, numbered, with what we see, who says what and the words on screen. A script without
// beats (written or pasted by hand) reads as it was written. Its PDF: ./pdf-link.
// A server component (it reads the language itself).

// "0:02–0:06" -> [2, 6] (seconds), for the timeline.
function span(time: string): [number, number] | null {
  const m = time.match(/(\d{1,2}):(\d{2})\s*[–—-]\s*(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const a = Number(m[1]) * 60 + Number(m[2]);
  const b = Number(m[3]) * 60 + Number(m[4]);
  return b > a ? [a, b] : null;
}

// The video as a bar: one segment per beat, as long as the beat lasts.
function Timeline({ beats }: { beats: ScriptBeat[] }) {
  const spans = beats.map((b) => span(b.time));
  const sized = spans.every(Boolean);
  const total = sized ? Math.max(...spans.map((x) => x![1])) : beats.length;
  return (
    <div aria-hidden className="flex flex-col gap-1.5">
      <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full">
        {beats.map((b, i) => (
          <span
            key={i}
            className="h-full rounded-[3px] first:rounded-l-full last:rounded-r-full"
            style={{
              flexGrow: sized ? spans[i]![1] - spans[i]![0] : 1,
              background: `rgb(var(--accent-rgb) / ${0.95 - (i / Math.max(1, beats.length - 1)) * 0.55})`,
            }}
          />
        ))}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted tabular-nums">
        <span>0:00</span>
        {sized && <span>{`${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`}</span>}
      </div>
    </div>
  );
}

// One beat as a storyboard card: a small vertical frame with the words on screen, what's said in
// large type, what we see in one quiet line.
function Beat({ beat, n, t }: { beat: ScriptBeat; n: number; t: T }) {
  const lines = speakerLines(beat.voice);
  const long = beat.on_screen.length > 34;
  return (
    <li className="script-beat grid grid-cols-[52px_1fr] gap-x-4 rounded-[18px] bg-white/[0.035] p-3 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.08)] @min-[40rem]:grid-cols-[60px_1fr]">
      <div
        className="relative flex aspect-[9/16] w-full flex-col items-center justify-center overflow-hidden rounded-[12px] bg-[linear-gradient(160deg,#3a3b40,#18181b)] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.18)]"
        title={beat.on_screen || undefined}
      >
        <span className="absolute top-1 left-1.5 font-mono text-[9.5px] font-semibold text-white/70 tabular-nums">{String(n).padStart(2, "0")}</span>
        {beat.on_screen ? (
          <span className="mx-0.5 line-clamp-4 rounded-[3px] bg-white px-0.5 py-px text-center text-[8px] leading-tight font-bold break-words text-black">{beat.on_screen}</span>
        ) : lines.length ? (
          <Mic size={16} className="text-white/45" aria-hidden />
        ) : (
          <Eye size={16} className="text-white/45" aria-hidden />
        )}
        {beat.time && <span className="absolute bottom-1 font-mono text-[8.5px] text-white/60 tabular-nums">{beat.time.split(/[–—-]/)[0]}</span>}
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-2 py-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h3 className="text-[15px] font-semibold text-ink">{beat.title || t(`Moment ${n}`, `Moment ${n}`)}</h3>
          {beat.time && <span className="font-mono text-[11.5px] text-muted tabular-nums">{beat.time}</span>}
        </div>
        {lines.length > 0 && (
          <div className="flex flex-col gap-1">
            {lines.map((l, i) => (
              <p key={i} className="text-[16px] leading-snug font-medium text-ink">
                {l.who && <span className="mr-2 align-[1px] text-[11px] font-semibold tracking-wide text-accent uppercase">{l.who}</span>}
                {t.lang === "fr" ? `« ${l.line} »` : `“${l.line}”`}
              </p>
            ))}
          </div>
        )}
        {beat.visual && (
          <p className="flex gap-2 text-[13.5px] leading-snug text-ink-2">
            <Eye size={14} className="mt-[3px] shrink-0 text-muted" aria-label={t("What we see", "Ce qu'on voit")} />
            <span className="whitespace-pre-wrap">{beat.visual}</span>
          </p>
        )}
        {long && (
          <span className="inline-block w-fit rounded-md bg-white px-2 py-0.5 text-[12.5px] font-semibold text-black shadow-[0_2px_10px_rgba(0,0,0,0.4)]">{beat.on_screen}</span>
        )}
      </div>
    </li>
  );
}

function Chip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-white/[0.07] px-2.5 text-[12px] font-medium text-ink-2 tabular-nums shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.1)]">
      {icon}
      {children}
    </span>
  );
}

export async function ScriptDocument({
  beats,
  body,
  plan,
  shots,
  showPlan = false,
  actions,
  footer,
}: {
  beats: ScriptBeat[];
  body: string;
  plan?: ShootPlan | null;
  shots?: string[];
  // The videographer's shoot plan (scenes, B-roll, props) under the script.
  showPlan?: boolean;
  actions?: ReactNode;
  footer?: ReactNode;
}) {
  const t = await getT();
  const seconds = plan?.length_seconds ? Math.round(plan.length_seconds) : null;
  return (
    <article className="flex flex-col gap-5">
      {(plan?.concept || seconds || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-72">
            {plan?.concept && <p className="font-serif text-[19px] leading-snug text-ink italic">{plan.concept}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {beats.length > 0 && <Chip icon={<Film size={12} aria-hidden />}>{beats.length}</Chip>}
              {seconds && <Chip icon={<Clock size={12} aria-hidden />}>{`${seconds} s`}</Chip>}
              {shots && shots.length > 0 && <Chip icon={<Clapperboard size={12} aria-hidden />}>{shots.length}</Chip>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {beats.length ? (
        <>
          {beats.length > 1 && <Timeline beats={beats} />}
          <ol className="flex flex-col gap-2.5">
            {beats.map((b, i) => (
              <Beat key={i} beat={b} n={i + 1} t={t} />
            ))}
          </ol>
        </>
      ) : (
        <div className="rounded-[16px] border border-white/[0.07] bg-white/[0.025] px-5 py-4 text-[14.5px] leading-relaxed whitespace-pre-wrap text-ink">{body}</div>
      )}
      {shots && shots.length > 0 && (
        <details className="rounded-[16px] bg-white/[0.03] px-4 py-3 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.07)]">
          <summary className="flex cursor-pointer items-center gap-2 text-[13.5px] font-medium text-ink-2">
            <Clapperboard size={14} aria-hidden /> {t(`What we'll film (${shots.length})`, `Ce qu'on va filmer (${shots.length})`)}
          </summary>
          <ol className="mt-3 grid list-decimal gap-x-8 gap-y-1 pl-5 text-[13.5px] text-ink-2 @min-[40rem]:grid-cols-2">
            {shots.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </details>
      )}
      {showPlan && plan && plan.scenes.length > 0 && (
        <details className="rounded-xl border border-line p-4">
          <summary className="cursor-pointer text-sm font-medium text-ink">
            {t(
              `Shoot plan: ${plan.scenes.length} scenes, B-roll, props and wardrobe`,
              `Plan de tournage : ${plan.scenes.length} scène${plan.scenes.length > 1 ? "s" : ""}, plans de coupe, accessoires et costumes`,
            )}
          </summary>
          <div className="mt-4">
            <ShootPlanView plan={plan} />
          </div>
        </details>
      )}
      {footer}
    </article>
  );
}
