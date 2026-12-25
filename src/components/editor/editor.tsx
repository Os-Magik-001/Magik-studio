"use client";

import { useEffect, useRef, useState, useTransition, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { ChevronFirst, ChevronLast, ChevronLeft, Clapperboard, Download, Image as ImageIcon, MessageSquareText, Palette, Pause, Play, Search, Send, Sparkles, Volume2, VolumeX } from "lucide-react";
import { addNote, sendChanges } from "@/app/actions/editor";
import { cancelEditJob, retryEditJob, sendVersionToClient } from "@/app/actions/workflow";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { useWindowState } from "@/components/desktop/context";
import { VersionStatusBadge } from "@/components/status";
import { StylePicker } from "@/components/typography/style-picker";
import { Button, buttonClass, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import type { EditorData, EditorNote } from "@/lib/editor-data";
import type { TimelineItem } from "@/lib/edit-timeline";
import { EDIT_FPS, frameCode } from "@/lib/edit-timeline";
import { sameTypography, type Typography } from "@/lib/typography";
import { Code, Composer, NoteList, noteFrom, type Stroke, type Target } from "./changes";
import { Covers } from "./covers";
import { useFrame, usePlayer, useSteadyUrl, type Player } from "./player";
import { Timeline } from "./timeline";
import { progressText } from "@/lib/progress";

// The editing room: the video on a stage, played or walked through frame by frame, its cut on a
// timeline, and the changes written where they belong. Everything goes to the engine at once.

type Tab = "changes" | "style" | "cover" | "footage";
const INK = "#ff4d4f";

export function Editor({ data, back, actions, footage }: { data: EditorData; back: { href: string; label: string }; actions?: ReactNode; footage?: ReactNode }) {
  const t = useT();
  const { versions, job } = data;
  const newest = versions[0];
  const [picked, setPicked] = useState(newest.id);
  // A new version opens by itself, wherever the team was.
  const [known, setKnown] = useState(newest.id);
  if (known !== newest.id) {
    setKnown(newest.id);
    setPicked(newest.id);
  }
  const version = versions.find((v) => v.id === picked) ?? newest;
  const own = { fps: version.preview?.fps ?? EDIT_FPS, duration: version.preview?.duration ?? version.timeline?.length ?? 0 };
  const { player, fps, duration, playing, speed, muted } = usePlayer(own.duration, own.fps);
  const { url, renew } = useSteadyUrl(version.url);

  const [tab, setTab] = useState<Tab>("changes");
  const [body, setBody] = useState("");
  const [target, setTarget] = useState<Target>("frame");
  const [subject, setSubject] = useState<TimelineItem | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [open, setOpen] = useState<EditorNote | null>(null);
  const [look, setLook] = useState<{ typography: Typography; asBrand: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, start] = useTransition();

  const [aw, ah] = data.aspect.split(":").map(Number);
  const busy = !!job && job.state !== "failed";
  // Which versions can still change: any of the team's own; for a client, the one in the studio's hands.
  const locked = busy
    ? null
    : data.internal
      ? null
      : version.id !== newest.id
        ? t("Open the newest version to change it.", "Ouvrez la version la plus récente pour la modifier.")
        : version.status === "client_review"
          ? t("The client is watching this version.", "Le client regarde cette version.")
          : version.status === "approved"
            ? t("Approved by the client.", "Approuvée par le client.")
            : null;
  const editable = !busy && !locked;
  const waiting = version.notes.filter((n) => !n.resolved);
  // The style to draw next, when it isn't the one this version wears: just picked, or picked
  // before and never drawn because the engine failed.
  const worn = version.look ?? data.style.initial;
  const next = look ?? (job?.state === "failed" ? { typography: data.style.initial, asBrand: false } : null);
  const styled = !!next && (next.asBrand || !sameTypography(next.typography, worn));
  const count = waiting.length + (body.trim() ? 1 : 0) + (styled ? 1 : 0);

  const clearStrokes = () => {
    setStrokes([]);
    setDrawing(false);
  };
  const goTo = (frame: number) => {
    setOpen(null);
    // A drawing belongs to the frame it was made on.
    if (strokes.length && frame !== player.get()) clearStrokes();
    player.seek(frame);
  };

  const make = () =>
    start(async () => {
      setError(null);
      // What is still in the box counts too.
      if (body.trim()) {
        const added = await addNote(noteFrom({ versionId: version.id, body, target, subject, strokes, atMs: Math.round((player.get() / fps) * 1000), t }));
        if (added.error) return setError(added.error);
        setBody("");
        clearStrokes();
        setSubject(null);
      }
      const res = await sendChanges({ versionId: version.id, typography: styled ? next.typography : undefined, asBrand: styled ? next.asBrand : undefined });
      if (res.error) return setError(res.error);
      setLook(null);
      setTab("changes");
    });

  useKeys(player, goTo);
  useEffect(() => player.measure(own.duration, own.fps), [player, own.duration, own.fps]);

  const tabs: { id: Tab; label: string; icon: ReactNode; mark?: boolean }[] = [
    { id: "changes", label: t("Changes", "Changements"), icon: <MessageSquareText size={15} aria-hidden /> },
    { id: "style", label: t("Style", "Style"), icon: <Palette size={15} aria-hidden />, mark: styled },
    { id: "cover", label: t("Cover", "Miniature"), icon: <ImageIcon size={15} aria-hidden /> },
    ...(footage ? [{ id: "footage" as const, label: t("Footage", "Images"), icon: <Clapperboard size={15} aria-hidden /> }] : []),
  ];

  return (
    <div className="win-room">
      <div className="lg-aurora" aria-hidden />
      {(busy || data.coverJob?.state === "busy") && <AutoRefresh seconds={5} />}

      <header className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2.5 @min-[60rem]:col-span-2">
        <div className="min-w-0 basis-full @min-[40rem]:basis-auto">
          <Link href={back.href} className="inline-flex items-center gap-0.5 text-[12.5px] text-muted transition-colors hover:text-ink">
            <ChevronLeft size={14} className="-ml-1" aria-hidden /> {back.label}
          </Link>
          <h1 className="max-w-[420px] truncate text-[19px] leading-tight font-semibold tracking-[-0.015em] text-ink">{data.title}</h1>
        </div>
        <div className="lg-row flex max-w-full gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none]" role="tablist" aria-label={t("Versions", "Versions")}>
          {[...versions].reverse().map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={v.id === version.id}
              onClick={() => {
                setPicked(v.id);
                setOpen(null);
                setSubject(null);
                clearStrokes();
              }}
              className={cx(
                "h-8 shrink-0 rounded-full px-3.5 text-[13px] font-medium tabular-nums transition-colors",
                v.id === version.id ? "bg-white/15 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]" : "text-muted hover:text-ink",
              )}
            >
              v{v.number}
            </button>
          ))}
        </div>
        {!data.internal && <VersionStatusBadge status={version.status} />}
        <div className="ml-auto flex items-center gap-2">
          {actions}
          {version.download && (
            <a href={version.download} className={buttonClass("secondary", "sm")}>
              <Download size={14} aria-hidden /> {t("Download", "Télécharger")}
            </a>
          )}
          {!data.internal && version.id === newest.id && version.status === "draft" && !busy && (
            <ActionForm action={sendVersionToClient}>
              <input type="hidden" name="versionId" value={version.id} />
              <SubmitButton size="sm" pendingText={t("Sending…", "Envoi…")}>
                <Send size={14} aria-hidden /> {t("Send to the client", "Envoyer au client")}
              </SubmitButton>
            </ActionForm>
          )}
          {!data.internal && version.status !== "draft" && (
            <Link href={`/review/${data.videoId}?v=${version.id}`} className={buttonClass("secondary", "sm")}>
              {t("Client review", "Révision client")}
            </Link>
          )}
        </div>
      </header>

          <Stage
            url={url}
            renew={renew}
            player={player}
            fps={fps}
            muted={muted}
            ratio={aw / ah}
            strokes={strokes}
            setStrokes={setStrokes}
            drawing={drawing}
            note={open}
          >
            {busy && (
              <div className="lg-pop absolute inset-x-3 bottom-3 z-20 mx-auto flex max-w-md items-center gap-3 rounded-full py-2 pr-2 pl-4 text-[13px]" role="status">
                <span className="size-2 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-ink">
                  {job.state === "queued" ? t("Waiting for the engine", "En attente du moteur") : job.made ? t(`v${newest.number} is here. Drawing its timeline…`, `La v${newest.number} est là. Dernière étape : sa ligne de temps…`) : t(`Making v${newest.number + 1}`, `Création de la v${newest.number + 1}`)}
                  {job.state === "running" && !job.made && job.progress && <span className="text-muted"> · {progressText(job.progress, t.lang)}</span>}
                </span>
                <form action={cancelEditJob}>
                  <input type="hidden" name="jobId" value={job.id} />
                  <button className="h-7 rounded-full px-3 text-[12px] text-muted hover:bg-white/10 hover:text-ink">{t("Cancel", "Annuler")}</button>
                </form>
              </div>
            )}
          </Stage>
          <Timeline
            version={version}
            notes={waiting}
            player={player}
            fps={fps}
            duration={duration}
            playing={playing}
            aspect={aw / ah}
            videoUrl={url}
            selected={subject?.id ?? null}
            onSeek={goTo}
            onSelect={(item) => {
              setSubject(item);
              if (item) {
                setTarget("frame");
                setTab("changes");
              }
            }}
          >
            <Transport player={player} fps={fps} frames={Math.round(duration * fps)} playing={playing} speed={speed} muted={muted} goTo={goTo} />
          </Timeline>

        <aside className="lg @container flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[20px] @min-[60rem]:col-start-2 @min-[60rem]:row-span-2 @min-[60rem]:row-start-2">
          <div role="tablist" aria-label={t("Tools", "Outils")} className="flex shrink-0 border-b border-white/[0.07] px-2 pt-1.5">
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={tab === x.id}
                onClick={() => setTab(x.id)}
                className={cx("relative inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-t-[12px] text-[12.5px] font-medium transition-colors", tab === x.id ? "text-ink after:absolute after:inset-x-4 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent" : "text-muted hover:text-ink-2")}
              >
                {x.icon} {x.label}
                {x.mark && <span className="size-1.5 rounded-full bg-accent" aria-hidden />}
              </button>
            ))}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
            {tab === "changes" && (
              <>
                {job?.state === "failed" && (
                  <div className="lg-row flex items-start gap-3 rounded-[14px] p-3 text-[13px]">
                    <p className="min-w-0 flex-1 text-danger">{job.error ?? t("The engine couldn't finish.", "Le moteur n'a pas pu terminer.")}</p>
                    <form action={retryEditJob}>
                      <input type="hidden" name="jobId" value={job.id} />
                      <button className="font-medium text-accent hover:underline">{t("Try again", "Réessayer")}</button>
                    </form>
                  </div>
                )}
                {editable && (
                  <Composer
                    versionId={version.id}
                    player={player}
                    fps={fps}
                    draft={{ body, setBody, target, setTarget }}
                    subject={subject}
                    clearSubject={() => setSubject(null)}
                    strokes={strokes}
                    drawing={drawing}
                    setDrawing={setDrawing}
                    clearStrokes={clearStrokes}
                    onPause={player.pause}
                  />
                )}
                {locked && <p className="lg-row rounded-[14px] px-3.5 py-3 text-[13px] text-ink-2">{locked}</p>}
                <NoteList
                  notes={version.notes}
                  fps={fps}
                  editable={editable}
                  activeId={open?.id ?? null}
                  onOpen={(n) => {
                    if (n.atMs !== null) goTo(Math.round((n.atMs / 1000) * fps));
                    setOpen(n);
                  }}
                />
              </>
            )}
            {tab === "style" && (
              <div className={cx(!editable && "pointer-events-none opacity-50")}>
                <StylePicker wide key={JSON.stringify(data.style.initial)} {...data.style} initial={look?.typography ?? data.style.initial} onChange={(typography, asBrand) => setLook({ typography, asBrand })} />
              </div>
            )}
            {tab === "cover" && <Covers versionId={version.id} covers={data.covers} job={data.coverJob} player={player} fps={fps} aspect={data.aspect} />}
            {tab === "footage" && footage}
          </div>

          {(tab === "changes" || tab === "style") && !locked && (
            <div className="flex shrink-0 flex-col gap-2 border-t border-white/[0.07] p-3.5">
              {error && <p className="text-[12.5px] text-danger">{error}</p>}
              <Button type="button" variant="primary" disabled={!count || sending || busy} onClick={make} className="w-full">
                <Sparkles size={15} aria-hidden />
                {sending ? t("Sending…", "Envoi…") : busy ? (job.made ? t("Almost ready", "Presque prêt") : t("The engine is on it", "Le moteur s'en occupe")) : t("Make the changes", "Faire les changements")}
                {count > 0 && !busy && <span className="ml-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-black/20 px-1.5 text-[11.5px] tabular-nums">{count}</span>}
              </Button>
            </div>
          )}
        </aside>
    </div>
  );
}

// Space plays; the arrows walk frame by frame (ten with Shift); J, K, L as in any editing
// software. Only in the window in front, and never while someone is typing.
function useKeys(player: Player, goTo: (frame: number) => void) {
  const win = useWindowState();
  const inFront = !win || win.focused;
  const latest = useRef({ player, goTo });
  useEffect(() => {
    latest.current = { player, goTo };
  });
  useEffect(() => {
    if (!inFront) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, select, [contenteditable]")) return;
      const { player: p, goTo: to } = latest.current;
      const at = p.get();
      const actions: Record<string, () => void> = {
        Space: p.toggle,
        ArrowLeft: () => to(at - (e.shiftKey ? 10 : 1)),
        ArrowRight: () => to(at + (e.shiftKey ? 10 : 1)),
        Home: () => to(0),
        End: () => to(p.last),
        KeyJ: () => to(at - p.snapshot().fps),
        KeyK: p.pause,
        KeyL: () => (p.snapshot().playing ? p.speed(p.snapshot().speed === 2 ? 1 : 2) : p.play()),
      };
      const act = actions[e.code];
      if (!act) return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inFront]);
}

function Transport({ player, fps, frames, playing, speed, muted, goTo }: { player: Player; fps: number; frames: number; playing: boolean; speed: number; muted: boolean; goTo: (frame: number) => void }) {
  const t = useT();
  const round = "grid size-9 place-items-center rounded-full text-ink-2 transition-colors hover:bg-white/10 hover:text-ink active:scale-95";
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <span className="lg-row inline-flex h-8 items-center gap-1.5 rounded-full px-3 font-mono text-[12.5px] whitespace-nowrap text-ink tabular-nums">
        <Code player={player} fps={fps} className="text-[12.5px] opacity-100" />
        <span className="hidden text-muted @min-[48rem]:inline">/ {frameCode(frames, fps)}</span>
      </span>
      <div className="mx-auto flex items-center gap-0.5">
        <button type="button" className={cx(round, "hidden @min-[30rem]:grid")} onClick={() => goTo(0)} aria-label={t("Start", "Début")} title={t("Start (Home)", "Début (Home)")}>
          <ChevronFirst size={18} aria-hidden />
        </button>
        <Step back onStep={(by) => goTo(player.get() + by)} className={round} />
        <button
          type="button"
          onClick={player.toggle}
          aria-label={playing ? t("Pause", "Pause") : t("Play", "Lecture")}
          title={t("Play (Space)", "Lecture (Espace)")}
          className="mx-1 grid size-11 place-items-center rounded-full bg-white text-[#17181b] shadow-[inset_0_-2px_4px_rgba(0,0,0,0.14),0_6px_18px_-6px_rgba(0,0,0,0.8)] transition-transform hover:scale-105 active:scale-95"
        >
          {playing ? <Pause size={18} fill="currentColor" aria-hidden /> : <Play size={18} fill="currentColor" className="ml-0.5" aria-hidden />}
        </button>
        <Step onStep={(by) => goTo(player.get() + by)} className={round} />
        <button type="button" className={cx(round, "hidden @min-[30rem]:grid")} onClick={() => goTo(frames)} aria-label={t("End", "Fin")} title={t("End (End)", "Fin (End)")}>
          <ChevronLast size={18} aria-hidden />
        </button>
      </div>
      <button type="button" onClick={() => player.speed()} aria-label={t("Speed", "Vitesse")} title={t("Speed", "Vitesse")} className={cx(round, "w-11 text-[12.5px] font-medium tabular-nums")}>
        {speed}×
      </button>
      <button type="button" onClick={() => player.mute()} aria-label={muted ? t("Sound on", "Activer le son") : t("Mute", "Couper le son")} className={round}>
        {muted ? <VolumeX size={17} aria-hidden /> : <Volume2 size={17} aria-hidden />}
      </button>
    </div>
  );
}

// One frame at a time; held down, it keeps walking.
function Step({ back, onStep, className }: { back?: boolean; onStep: (by: number) => void; className: string }) {
  const t = useT();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(onStep);
  useEffect(() => {
    latest.current = onStep;
  });
  const by = back ? -1 : 1;
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const walk = () => {
    latest.current(by);
    timer.current = setTimeout(walk, 90);
  };
  return (
    <button
      type="button"
      aria-label={back ? t("One frame back", "Une image en arrière") : t("One frame forward", "Une image en avant")}
      title={back ? t("Frame back (←)", "Image précédente (←)") : t("Frame forward (→)", "Image suivante (→)")}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        onStep(by);
        timer.current = setTimeout(walk, 380);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={(e) => e.detail === 0 && onStep(by)}
      className={cx(className, "touch-none")}
    >
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden className={cx(!back && "rotate-180")}>
        <path d="M11.8 3.6 5.9 8.5a.65.65 0 0 0 0 1l5.9 4.9c.42.35 1.05.05 1.05-.5V4.1c0-.55-.63-.85-1.05-.5Z" fill="currentColor" />
        <rect x="2.6" y="3.4" width="1.9" height="11.2" rx="0.95" fill="currentColor" />
      </svg>
    </button>
  );
}

function Stage({
  url,
  renew,
  player,
  fps,
  muted,
  ratio,
  strokes,
  setStrokes,
  drawing,
  note,
  children,
}: {
  url: string | null;
  renew: () => void;
  player: Player;
  fps: number;
  muted: boolean;
  ratio: number;
  strokes: Stroke[];
  setStrokes: (s: Stroke[]) => void;
  drawing: boolean;
  note: EditorNote | null;
  children: ReactNode;
}) {
  const t = useT();
  const [close, setClose] = useState(false);
  const surface = useRef<SVGSVGElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const has = !!url;
  useEffect(() => {
    player.attach(video.current);
    return () => player.attach(null);
  }, [player, has]);
  const point = (e: ReactPointerEvent): [number, number] => {
    const box = surface.current!.getBoundingClientRect();
    const in01 = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000;
    return [in01((e.clientX - box.left) / box.width), in01((e.clientY - box.top) / box.height)];
  };
  const inkClass = drawing ? "cursor-crosshair touch-none" : "pointer-events-none";
  return (
    <div className="relative min-h-0 min-w-0 @min-[60rem]:col-start-1 @min-[60rem]:row-start-2">
      <div className={cx("room-stage grid rounded-[20px] bg-black/55 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.12),inset_0_1px_0_rgba(255,255,255,0.08)]", close ? "overflow-auto" : "overflow-hidden")} style={{ "--ratio": ratio } as CSSProperties}>
        <div className={cx("room-frame relative m-auto", close && "is-close")}>
          {url ? (
            <video
              ref={video}
              src={`${url}#t=0.001`}
              playsInline
              preload="auto"
              muted={muted}
              onClick={player.toggle}
              onError={renew}
              className="absolute inset-0 h-full w-full"
              {...player.events}
            />
          ) : (
            <p className="absolute inset-0 grid place-items-center text-[13px] text-muted">{t("This version's file is missing.", "Le fichier de cette version est introuvable.")}</p>
          )}
          <svg
            ref={surface}
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className={cx("absolute inset-0 z-10 h-full w-full", inkClass)}
            onPointerDown={(e) => {
              if (!drawing) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setStrokes([...strokes, [point(e)]]);
            }}
            onPointerMove={(e) => {
              if (!drawing || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              setStrokes([...strokes.slice(0, -1), [...(strokes.at(-1) ?? []), point(e)]]);
            }}
            aria-hidden
          >
            <Ink strokes={strokes} />
            {note && !strokes.length && <NoteInk note={note} player={player} fps={fps} />}
          </svg>
        </div>
      </div>
      <button type="button" onClick={() => setClose(!close)} aria-pressed={close} aria-label={t("Look closer", "Voir de plus près")} title={t("Look closer", "Voir de plus près")} className={cx("lg-pop absolute top-3 right-3 z-20 grid size-9 place-items-center rounded-full", close ? "text-accent" : "text-ink-2 hover:text-ink")}>
        <Search size={15} aria-hidden />
      </button>
      {children}
    </div>
  );
}

const Ink = ({ strokes }: { strokes: Stroke[] }) =>
  strokes.map((s, i) => <polyline key={i} points={s.map(([x, y]) => `${x * 1000},${y * 1000}`).join(" ")} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />);

// A note's drawing shows on the frame it was made on.
function NoteInk({ note, player, fps }: { note: EditorNote; player: Player; fps: number }) {
  const frame = useFrame(player);
  return note.atMs !== null && Math.abs(frame - (note.atMs / 1000) * fps) < 2 ? <Ink strokes={note.strokes} /> : null;
}

