"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowUp, Check, Film, PenLine, Trash2, X } from "lucide-react";
import { addNote, removeNote } from "@/app/actions/editor";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { l, type L } from "@/lib/i18n";
import { frameCode, type TimelineItem } from "@/lib/edit-timeline";
import type { EditorNote } from "@/lib/editor-data";
import { useFrame, type Player } from "./player";

// The changes to ask for: written on the frame on screen, or on the whole video. They pile up
// until the team sends them to the engine together.

export type Stroke = [number, number][];
export type Target = "frame" | "video";

const FRAME_IDEAS: L[] = [l("Cut this shot", "Couper ce plan"), l("Another shot", "Un autre plan"), l("Zoom in", "Zoomer"), l("Bigger text", "Texte plus gros"), l("Remove the text", "Retirer le texte"), l("Add B-roll", "Ajouter un plan de coupe"), l("Sound effect", "Effet sonore")];
const VIDEO_IDEAS: L[] = [l("Faster pace", "Rythme plus rapide"), l("Shorter", "Plus courte"), l("Stronger hook", "Accroche plus forte"), l("Other music", "Autre musique"), l("Bigger captions", "Sous-titres plus gros"), l("Warmer colors", "Couleurs plus chaudes"), l("More B-roll", "Plus de plans de coupe")];

type Draft = { body: string; setBody: (s: string) => void; target: Target; setTarget: (t: Target) => void };

export function Composer({
  versionId,
  player,
  fps,
  draft,
  subject,
  clearSubject,
  strokes,
  drawing,
  setDrawing,
  clearStrokes,
  onPause,
}: {
  versionId: string;
  player: Player;
  fps: number;
  draft: Draft;
  // The block picked on the timeline: the note is about it.
  subject: TimelineItem | null;
  clearSubject: () => void;
  strokes: Stroke[];
  drawing: boolean;
  setDrawing: (on: boolean) => void;
  clearStrokes: () => void;
  onPause: () => void;
}) {
  const t = useT();
  const box = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, start] = useTransition();
  const { body, setBody, target, setTarget } = draft;
  const frame = target === "frame";

  const add = () =>
    start(async () => {
      if (!body.trim() || sending) return;
      const res = await addNote(noteFrom({ versionId, body, target, subject, strokes, atMs: Math.round((player.get() / fps) * 1000), t }));
      setError(res.error ?? null);
      if (res.error) return;
      setBody("");
      clearStrokes();
      clearSubject();
      box.current?.focus();
    });
  const idea = (text: string) => {
    setBody(body.trim() ? `${body.trim()}, ${text.charAt(0).toLowerCase()}${text.slice(1)}` : text);
    box.current?.focus();
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div role="radiogroup" aria-label={t("What to change", "Quoi changer")} className="lg-row flex rounded-full p-1">
        {(["frame", "video"] as const).map((x) => (
          <button
            key={x}
            type="button"
            role="radio"
            aria-checked={target === x}
            onClick={() => {
              setTarget(x);
              if (x === "frame") onPause();
            }}
            className={cx(
              "inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-[12.5px] font-medium transition-[background-color,color,box-shadow] duration-200",
              target === x ? "bg-white/15 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_8px_-2px_rgba(0,0,0,0.5)]" : "text-muted hover:text-ink",
            )}
          >
            {x === "frame" ? (
              <>
                {t("This frame", "Cette image")} <Code player={player} fps={fps} />
              </>
            ) : (
              <>
                <Film size={14} aria-hidden /> {t("Whole video", "Toute la vidéo")}
              </>
            )}
          </button>
        ))}
      </div>

      <div className="rounded-[16px] bg-white/[0.06] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.16),inset_0_1px_2px_rgba(0,0,0,0.3)] transition-shadow focus-within:shadow-[inset_0_0_0_1px_var(--accent),0_0_0_4px_rgb(var(--accent-rgb)/0.16)]">
        {frame && subject && (
          <div className="flex px-2.5 pt-2.5">
            <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-accent-soft py-1 pr-1 pl-2.5 text-[12px] font-medium text-accent">
              <span className="truncate">{[t(subject.kind), subject.text].filter(Boolean).join(" · ")}</span>
              <button type="button" onClick={clearSubject} aria-label={t("Clear", "Effacer")} className="grid size-5 shrink-0 place-items-center rounded-full hover:bg-white/15">
                <X size={12} aria-hidden />
              </button>
            </span>
          </div>
        )}
        <textarea
          ref={box}
          value={body}
          maxLength={2000}
          rows={2}
          onFocus={() => frame && onPause()}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            }
          }}
          aria-label={frame ? t("What to change on this frame", "Quoi changer sur cette image") : t("What to change in the whole video", "Quoi changer dans toute la vidéo")}
          placeholder={frame ? t("What to change here?", "Quoi changer ici ?") : t("What to change everywhere?", "Quoi changer partout ?")}
          className="field-sizing-content max-h-40 min-h-[58px] w-full resize-none bg-transparent px-3.5 pt-3 text-[14px] leading-snug text-ink outline-none placeholder:text-muted/80"
        />
        <div className="flex items-center gap-1.5 px-2 pb-2">
          {frame && (
            <button
              type="button"
              aria-pressed={drawing}
              onClick={() => {
                onPause();
                setDrawing(!drawing);
              }}
              className={cx("inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] transition-colors", drawing ? "bg-[#ff4d4f] text-white" : "text-muted hover:bg-white/10 hover:text-ink")}
            >
              <PenLine size={14} aria-hidden /> {t("Draw", "Dessiner")}
            </button>
          )}
          {strokes.length > 0 && (
            <button type="button" onClick={clearStrokes} className="px-1.5 text-[12px] text-muted hover:text-ink">
              {t("Clear", "Effacer")}
            </button>
          )}
          <button
            type="button"
            onClick={add}
            disabled={!body.trim() || sending}
            aria-label={t("Add this change", "Ajouter ce changement")}
            title={t("Add (Enter)", "Ajouter (Entrée)")}
            className="ml-auto grid size-8 place-items-center rounded-full bg-white text-[#17181b] transition-[opacity,transform] enabled:hover:scale-105 enabled:active:scale-95 disabled:opacity-25"
          >
            <ArrowUp size={16} strokeWidth={2.5} aria-hidden />
          </button>
        </div>
      </div>
      {error && <p className="px-1 text-[12.5px] text-danger">{error}</p>}
      <div className="flex flex-wrap gap-1.5">
        {(frame ? FRAME_IDEAS : VIDEO_IDEAS).map((x) => (
          <button key={x.en} type="button" onClick={() => idea(t(x))} className="h-7 rounded-full bg-white/[0.06] px-2.5 text-[12px] text-ink-2 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12)] transition-colors hover:bg-white/[0.13] hover:text-ink">
            {t(x)}
          </button>
        ))}
      </div>
    </div>
  );
}

// What a draft becomes once it's added.
export function noteFrom({ versionId, body, target, subject, strokes, atMs, t }: { versionId: string; body: string; target: Target; subject: TimelineItem | null; strokes: Stroke[]; atMs: number; t: (x: L) => string }) {
  const about = target === "frame" && subject ? `${t(subject.kind)}${subject.text ? ` « ${subject.text.slice(0, 120)} »` : ""} : ` : "";
  return { versionId, body: `${about}${body.trim()}`, atMs: target === "frame" ? atMs : null, mark: target === "frame" && strokes.length ? { strokes } : null };
}

export function Code({ player, fps, className }: { player: Player; fps: number; className?: string }) {
  return <span className={cx("font-mono text-[11.5px] tabular-nums opacity-80", className)}>{frameCode(useFrame(player), fps)}</span>;
}

export function NoteList({ notes, fps, editable, activeId, onOpen }: { notes: EditorNote[]; fps: number; editable: boolean; activeId: string | null; onOpen: (n: EditorNote) => void }) {
  const t = useT();
  const [removing, start] = useTransition();
  const shown = [...notes].sort((a, b) => Number(a.resolved) - Number(b.resolved) || (a.atMs ?? -1) - (b.atMs ?? -1));
  if (!shown.length) return null;
  return (
    <ul className="flex flex-col gap-1.5" aria-label={t("Changes", "Changements")}>
      {shown.map((n) => (
        <li key={n.id} className={cx("group lg-row flex items-start gap-2 rounded-[14px] py-2 pr-2 pl-2.5 transition-shadow", activeId === n.id && "shadow-[inset_0_0_0_1px_var(--accent)]", n.resolved && "opacity-50")}>
          <button type="button" onClick={() => onOpen(n)} className="flex min-w-0 flex-1 items-start gap-2 text-left">
            <span className={cx("mt-px inline-flex h-5 shrink-0 items-center rounded-full px-2 font-mono text-[10.5px] tabular-nums", n.atMs === null ? "bg-white/10 text-ink-2" : "bg-accent-soft text-accent")}>
              {n.resolved ? <Check size={11} aria-hidden /> : n.atMs === null ? <Film size={11} aria-label={t("Whole video", "Toute la vidéo")} /> : frameCode((n.atMs / 1000) * fps, fps)}
            </span>
            <span className="min-w-0 text-[13px] leading-snug break-words text-ink">
              {n.body}
              {!n.mine && n.author && <span className="block text-[11.5px] text-muted">{n.author}</span>}
            </span>
          </button>
          {n.strokes.length > 0 && <PenLine size={13} className="mt-1 shrink-0 text-muted" aria-label={t("With a drawing", "Avec un dessin")} />}
          {editable && n.mine && !n.resolved && (
            <button type="button" disabled={removing} onClick={() => start(async () => void (await removeNote(n.id)))} aria-label={t("Remove this change", "Retirer ce changement")} className="grid size-6 shrink-0 place-items-center rounded-full text-muted opacity-60 transition-[opacity,color] group-hover:opacity-100 hover:text-danger focus-visible:opacity-100">
              <Trash2 size={13} aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
