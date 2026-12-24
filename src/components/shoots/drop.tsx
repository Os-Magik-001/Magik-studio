"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy, Ellipsis, Film, FolderClosed, FolderOpen, FolderTree, Link2, MapPin, Plus, Trash2, UploadCloud, X } from "lucide-react";
import { PageFace } from "@/components/analytics/page-face";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { LocalDate } from "@/components/local-date";
import { CtaLink, Trouble, ctaClass, quietClass } from "@/components/production/frame";
import { useTop } from "@/components/production/stage";
import { useUploads } from "@/components/uploader";
import { Input, Select, cx } from "@/components/ui";
import { registerFootage, markFootageComplete } from "@/app/actions/workflow";
import { dropDriveLink, moveFootage, readShootDay, removeFootage, sortShootDay, type DayRead } from "@/app/actions/footage";
import { TONE } from "@/lib/analytics/tones";
import { dropState, folderName, nextWaiting } from "@/lib/shoots/footage";
import type { DropFile, DropVideo, ShootDrop } from "@/lib/shoots/footage-data";
import { formatBytes } from "@/lib/workflow";

// The footage of a shoot, handed over one video at a time: every video has its own page, with its
// name in big, so its files can't land in another one. The list beside it says what is still
// missing. A Drive folder of the whole day can be sorted in one go, one subfolder per video.

// One direct upload, at most (Supabase's limit): camera files come through Google Drive.
const UPLOAD_LIMIT = 50 * 1024 * 1024;
const tint = (c: string) => ({ "--tint": c }) as CSSProperties;
const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");

type At = { key: string; dir: "next" | "back" };

export function ShootDropPage({ data, face, start, driveEmail }: { data: ShootDrop; face: string | null; start: string; driveEmail: string | null }) {
  const t = useT();
  const { videos, client } = data;
  const many = videos.length > 1;
  const done = videos.filter((v) => v.done).length;
  const allDone = done === videos.length;
  // A video's page, "day" (one folder for the whole day) or "end".
  const [at, setAt] = useState<At>({ key: allDone ? "end" : start, dir: "next" });
  const order = useCallback((key: string) => (key === "day" ? -1 : key === "end" ? videos.length : videos.findIndex((v) => v.id === key)), [videos]);
  const go = useCallback((key: string) => setAt((now) => ({ key, dir: order(key) < order(now.key) ? "back" : "next" })), [order]);
  const top = useTop(at.key);
  const [dayLink, setDayLink] = useState("");

  // Files dropped on a video's line go to that video, whatever page is open.
  const starters = useRef(new Map<string, (files: File[]) => void>());
  const register = useCallback((id: string, start: (files: File[]) => void) => {
    starters.current.set(id, start);
    return () => void starters.current.delete(id);
  }, []);

  // A file let go beside a video never opens in the browser in place of the page.
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  // The files each video already has, to notice one that belongs to another.
  const holder = useMemo(() => new Map(videos.flatMap((v) => v.files.map((f) => [`${f.name}|${f.size}`, v] as const))), [videos]);
  const heldElsewhere = useCallback((videoId: string, file: File) => {
    const v = holder.get(`${file.name}|${file.size}`);
    return v && v.id !== videoId ? v.title : null;
  }, [holder]);

  const [c1, c2, c3] = [data.colors[0], data.colors[1] ?? data.colors[0], data.colors[2] ?? data.colors[1] ?? data.colors[0]];
  const light = { "--c1": c1 ?? "var(--accent)", "--c2": c2 ?? "#e24d8b", "--c3": c3 ?? "#338ced" } as CSSProperties;

  return (
    <div className="prod-stage" style={light}>
      <div aria-hidden className="prod-light" />
      {top}
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <PageFace src={face} name={client.name} size={46} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] font-semibold tracking-[-0.015em] text-ink">{client.name}</h1>
          <p className="flex flex-wrap items-center gap-x-3 text-[14px] text-ink-2">
            {data.startsAt && <LocalDate value={data.startsAt} preset="short" />}
            {data.location && (
              <span className="flex min-w-0 items-center gap-1">
                <MapPin size={14} className="shrink-0" aria-hidden /> <span className="truncate">{data.location}</span>
              </span>
            )}
          </p>
        </div>
        {many && (
          <p className="flex items-center gap-3.5" aria-label={t(`${done} of ${videos.length} videos handed over`, `${done} vidéos remises sur ${videos.length}`)}>
            <span aria-hidden className="prod-tube !mt-0 w-40 !flex-none @max-[44rem]:hidden">
              <i style={{ width: `${(done / videos.length) * 100}%` }} />
            </span>
            <span aria-hidden className="text-[26px] font-bold tracking-[-0.03em] text-ink tabular-nums">
              {done}
              <span className="text-ink-2/60">/{videos.length}</span>
            </span>
          </p>
        )}
      </header>

      <div className={cx("mt-6 grid flex-1 items-start gap-x-10 gap-y-6", many && "@min-[56rem]:grid-cols-[300px_minmax(0,1fr)]")}>
        {many && (
          <nav aria-label={t("Videos", "Vidéos")} className="flex min-w-0 flex-col gap-2.5">
            <ol className="drop-list">
              {videos.map((v, i) => (
                <VideoLine key={v.id} video={v} index={i} on={at.key === v.id} onOpen={() => go(v.id)} onFiles={(files) => (go(v.id), starters.current.get(v.id)?.(files))} />
              ))}
            </ol>
            {driveEmail && !allDone && (
              <button type="button" onClick={() => go("day")} aria-current={at.key === "day" ? "page" : undefined} className={cx("flex items-center gap-3 rounded-[20px] px-3 py-3 text-left text-[15px] font-medium transition-colors", at.key === "day" ? "bg-white/[0.12] text-ink" : "text-ink-2 hover:bg-white/[0.07] hover:text-ink")}>
                <span className="lg-chip h-9 w-9 rounded-[12px]" style={tint(TONE.blue)}>
                  <FolderTree size={18} aria-hidden />
                </span>
                {t("One folder for the whole day", "Un dossier pour toute la journée")}
              </button>
            )}
          </nav>
        )}

        <div className="min-w-0">
          {videos.map((v, i) => (
            <VideoPage
              key={v.id}
              video={v}
              index={i}
              videos={videos}
              hidden={at.key !== v.id}
              dir={at.dir}
              driveEmail={driveEmail}
              register={register}
              heldElsewhere={heldElsewhere}
              onDay={(link) => (setDayLink(link), go("day"))}
              onDone={() => go(nextWaiting(videos, v.id)?.id ?? "end")}
            />
          ))}
          {at.key === "day" && driveEmail && <DayPage key={dayLink} videoId={start} videos={videos} client={client.name} driveEmail={driveEmail} link={dayLink} onSorted={() => go(videos.find((v) => !v.done)?.id ?? "end")} onBack={() => go(nextWaiting(videos, "")?.id ?? "end")} />}
          {at.key === "end" && <End videos={videos} />}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ the list

function VideoLine({ video, index, on, onOpen, onFiles }: { video: DropVideo; index: number; on: boolean; onOpen: () => void; onFiles: (files: File[]) => void }) {
  const t = useT();
  const [over, setOver] = useState(false);
  const state = dropState({ files: video.files.length, done: video.done });
  const n = video.files.length;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={on ? "page" : undefined}
        data-over={over ? "" : undefined}
        className="drop-line"
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(false);
          onFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <span className="drop-number" data-state={state}>
          {state === "done" ? <Check size={18} strokeWidth={3} aria-hidden /> : index + 1}
        </span>
        <span className="drop-words min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] leading-snug font-medium text-ink">{video.title}</span>
          <span className="block text-[13px] text-ink-2">
            {state === "done" ? t("Handed over", "Remise") : n === 0 ? t("Nothing yet", "Rien encore") : t(n === 1 ? "1 file" : `${n} files`, n === 1 ? "1 fichier" : `${n} fichiers`)}
          </span>
        </span>
      </button>
    </li>
  );
}

// ------------------------------------------------------------ one video

function VideoPage({
  video,
  index,
  videos,
  hidden,
  dir,
  driveEmail,
  register,
  heldElsewhere,
  onDay,
  onDone,
}: {
  video: DropVideo;
  index: number;
  videos: DropVideo[];
  hidden: boolean;
  dir: "next" | "back";
  driveEmail: string | null;
  register: (id: string, start: (files: File[]) => void) => () => void;
  heldElsewhere: (videoId: string, file: File) => string | null;
  onDay: (link: string) => void;
  onDone: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const many = videos.length > 1;
  const [adding, setAdding] = useState(false);
  const { items, start, cancel } = useUploads({
    bucket: "footage",
    folder: video.id,
    multiple: true,
    maxBytes: UPLOAD_LIMIT,
    tooBig: driveEmail ? t("Over 50 MB: put it in Google Drive.", "Plus de 50 Mo : mettez-le dans Google Drive.") : t("Over 50 MB: too big to send here.", "Plus de 50 Mo : trop lourd pour l'envoyer ici."),
    refuse: (file) => {
      const other = heldElsewhere(video.id, file);
      return other ? t(`Already in “${other}”.`, `Déjà dans «\u00a0${other}\u00a0».`) : null;
    },
    onUploaded: async ({ path, file }) => {
      const res = await registerFootage({ videoId: video.id, path, fileName: file.name, size: file.size, contentType: file.type });
      if (!res.error) router.refresh();
      return res;
    },
  });
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });
  useEffect(
    () =>
      register(video.id, (files) => {
        setAdding(true);
        startRef.current(files);
      }),
    [register, video.id],
  );

  const underWay = items.filter((i) => i.state === "uploading" || i.state === "saving").length;
  // What is still going up or was refused; a file that arrived shows with the others.
  const open = !video.done || adding || video.late > 0;
  const pending = items.filter((i) => i.state !== "done" && (open || i.state !== "error"));
  // A file that was refused is brought into sight: why is written on it.
  const refused = pending.filter((i) => i.state === "error").length;
  const waiting = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (refused) waiting.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [refused]);

  return (
    <section hidden={hidden} data-dir={dir} aria-label={video.title} className="prod-page">
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2.5 text-[15px] font-medium text-ink-2">
          {many ? t(`Video ${index + 1} of ${videos.length}`, `Vidéo ${index + 1} sur ${videos.length}`) : t("Footage", "Images")}
          {video.done && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-[13px] font-semibold text-success">
              <Check size={14} strokeWidth={3} aria-hidden /> {t("Handed over", "Remise")}
            </span>
          )}
        </p>
        <h2 className="prod-title is-wide text-ink">{video.title}</h2>
        {open && many && <p className="text-[17px] text-ink-2">{t("Only this video's footage here.", "Seulement les images de cette vidéo ici.")}</p>}
      </div>

      {open && (
        <div className={cx("mt-6 grid grid-cols-1 gap-4", driveEmail && "@min-[48rem]:grid-cols-2")}>
          {driveEmail && <DriveTile videoId={video.id} email={driveEmail} onDay={onDay} />}
          <FilesTile onFiles={start} />
        </div>
      )}

      {(pending.length > 0 || video.files.length > 0) && (
        <div className="mt-5">
          <ul ref={waiting} className="grid scroll-mt-4 scroll-mb-32 grid-cols-1 gap-2 @min-[48rem]:grid-cols-2">
            {pending.map((i) => (
              <li key={i.id} className="lg-row relative flex min-h-[58px] items-center gap-3 overflow-hidden rounded-[18px] py-2 pr-2 pl-3">
                <span className="lg-chip h-9 w-9 rounded-[11px]" style={tint(i.state === "error" ? "var(--danger)" : TONE.orange)}>
                  <Film size={17} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14.5px] font-medium text-ink">{i.file.name}</span>
                  <span className={cx("block text-[13px]", i.error ? "text-danger" : "text-ink-2")}>
                    {i.error ?? (i.state === "saving" ? t("Finishing…", "Finalisation…") : `${Math.round(i.progress * 100)}${t("%", " %")}`)}
                  </span>
                </span>
                {i.state !== "saving" && (
                  <button type="button" onClick={() => cancel(i.id)} aria-label={t(`Take out ${i.file.name}`, `Enlever ${i.file.name}`)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-white/10 hover:text-ink">
                    <X size={16} aria-hidden />
                  </button>
                )}
                {i.state === "uploading" && <span aria-hidden className="absolute bottom-0 left-0 h-[3px] rounded-full bg-accent transition-[width]" style={{ width: `${i.progress * 100}%` }} />}
              </li>
            ))}
          </ul>
          <Files video={video} videos={videos} className={pending.length ? "mt-2" : undefined} />
        </div>
      )}

      <div className={cx("mt-7 flex flex-wrap items-center gap-x-4 gap-y-3", open && video.files.length > 0 && "drop-bar")}>
        {!video.done || video.late > 0 ? (
          <ActionForm action={markFootageComplete} onSuccess={() => (setAdding(false), onDone())}>
            <input type="hidden" name="videoId" value={video.id} />
            <SubmitButton pendingText={t("One moment…", "Un instant…")} className="prod-cta" disabled={!video.files.length || underWay > 0}>
              {underWay > 0 ? (
                t(`${underWay} on their way…`, `${underWay} en cours d'envoi…`)
              ) : (
                <>
                  <Check size={20} strokeWidth={2.6} aria-hidden />
                  {video.done ? t("Send the new files", "Remettre les nouveaux fichiers") : many ? t("That's all for this video", "C'est tout pour cette vidéo") : t("That's all", "C'est tout")}
                </>
              )}
            </SubmitButton>
          </ActionForm>
        ) : (
          <>
            {nextWaiting(videos, video.id) ? (
              <button type="button" onClick={onDone} className={ctaClass()}>
                {t("Next video", "Vidéo suivante")} <ArrowRight size={19} strokeWidth={2.4} aria-hidden />
              </button>
            ) : (
              <CtaLink href="/shoots" variant="secondary">
                {t("Back to the shoots", "Retour aux tournages")}
              </CtaLink>
            )}
            {!adding && (
              <button type="button" onClick={() => setAdding(true)} className={quietClass}>
                <Plus size={16} aria-hidden /> {t("Add footage", "Ajouter des images")}
              </button>
            )}
          </>
        )}
        {!video.done && <span className={cx("text-[14px] text-ink-2", video.files.length > 0 && "pr-4 @max-[44rem]:hidden")}>{video.files.length ? t("The edit starts right away.", "Le montage commence tout de suite.") : t("Add the footage first.", "Ajoutez d'abord les images.")}</span>}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ the two ways in

function DriveTile({ videoId, email, onDay }: { videoId: string; email: string; onDay: (link: string) => void }) {
  const t = useT();
  const [link, setLink] = useState("");
  const [said, setSaid] = useState<{ error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();
  const send = () =>
    startTransition(async () => {
      const r = await dropDriveLink(videoId, link);
      if (r.day) return onDay(link);
      setSaid(r);
      if (!r.error) setLink("");
    });
  return (
    <form
      className="drop-tile lg"
      style={tint(TONE.blue)}
      onSubmit={(e) => {
        e.preventDefault();
        if (link.trim() && !pending) send();
      }}
    >
      <span className="lg-chip h-14 w-14 rounded-[18px]">
        <FolderOpen size={27} aria-hidden />
      </span>
      <span>
        <span className="block text-[20px] font-semibold tracking-[-0.02em] text-ink">Google Drive</span>
        <span className="block text-[14px] text-ink-2">{t("Camera files, any size", "Fichiers de caméra, toute taille")}</span>
      </span>
      <span className="mt-auto flex w-full items-center gap-2">
        <Input value={link} onChange={(e) => (setLink(e.target.value), setSaid({}))} type="url" inputMode="url" aria-label={t("Link of this video's folder", "Lien du dossier de cette vidéo")} placeholder={t("Link of this video's folder", "Lien du dossier de cette vidéo")} className="h-12 min-w-0 flex-1 !rounded-full !px-5 !text-[15px]" />
        <button type="submit" disabled={pending || !link.trim()} aria-label={t("Add", "Ajouter")} aria-busy={pending} className="glass-tint flex h-12 w-12 shrink-0 items-center justify-center rounded-full disabled:opacity-40">
          {pending ? <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-2 border-black/25 border-t-black" /> : <ArrowRight size={20} strokeWidth={2.4} aria-hidden />}
        </button>
      </span>
      {said.error || said.message ? (
        <span role={said.error ? "alert" : "status"} className={cx("text-[14px] leading-snug", said.error ? "text-danger" : "text-success")}>
          {said.error ?? said.message}
        </span>
      ) : (
        <CopyLine label={t("Share it first with", "Partagez-le d'abord avec")} text={email} />
      )}
    </form>
  );
}

function FilesTile({ onFiles }: { onFiles: (files: File[]) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div className="relative min-w-0">
      <button
        type="button"
        className="drop-tile lg h-full w-full text-left"
        style={tint(TONE.pink)}
        data-over={over ? "" : undefined}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setOver(false);
          onFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <span className="lg-chip h-14 w-14 rounded-[18px]">
          <UploadCloud size={27} aria-hidden />
        </span>
        <span>
          <span className="block text-[20px] font-semibold tracking-[-0.02em] text-ink">{t("Files", "Fichiers")}</span>
          <span className="block text-[14px] text-ink-2">{t("Up to 50 MB each", "Jusqu'à 50 Mo chacun")}</span>
        </span>
        <span className="drop-well mt-auto">
          <span className="@max-[48rem]:hidden">{t("Drop them here or choose them", "Déposez-les ici ou choisissez-les")}</span>
          <span className="@min-[48rem]:hidden">{t("Choose the files", "Choisir les fichiers")}</span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="video/*,.mxf,.mts,.m2ts,.braw,.r3d,.crm"
        multiple
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => {
          // Copied first: the list empties with the field.
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

function CopyLine({ label, text }: { label?: string; text: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(id);
  }, [copied]);
  return (
    <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})} className="group flex max-w-full min-w-0 items-center gap-2 text-left text-[13px] text-ink-2 hover:text-ink">
      <span className="min-w-0">
        {label && <span className="block">{label}</span>}
        <span className="block truncate font-medium text-ink" title={text}>
          {text}
        </span>
      </span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] group-hover:bg-white/[0.16]">
        {copied ? <Check size={15} strokeWidth={3} className="text-success" aria-hidden /> : <Copy size={15} aria-hidden />}
      </span>
      <span className="sr-only" role="status">
        {copied ? t("Copied", "Copié") : ""}
      </span>
      <span className="sr-only">{t("Copy", "Copier")}</span>
    </button>
  );
}

// ------------------------------------------------------------ the files a video holds

const SHOWN = 8;

function Files({ video, videos, className }: { video: DropVideo; videos: DropVideo[]; className?: string }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const list = all ? video.files : video.files.slice(0, SHOWN);
  return (
    <>
      <ul className={cx("grid grid-cols-1 items-start gap-2 @min-[48rem]:grid-cols-2", className)}>
        {list.map((f) => (
          <FileLine key={f.id} file={f} video={video} videos={videos} />
        ))}
      </ul>
      {video.files.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className={cx(quietClass, "mt-1")}>
          {all ? t("Show less", "Voir moins") : t(`See all ${video.files.length}`, `Voir les ${video.files.length}`)}
        </button>
      )}
    </>
  );
}

function FileLine({ file, video, videos }: { file: DropFile; video: DropVideo; videos: DropVideo[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const others = videos.map((v, i) => ({ ...v, index: i })).filter((v) => v.id !== video.id && !v.editing);
  // What the row opens is brought into sight, above the bar at the bottom.
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);
  const act = (what: () => Promise<{ error?: string }>) =>
    startTransition(async () => {
      const r = await what();
      setError(r.error ?? null);
      if (!r.error) setOpen(false);
    });
  return (
    <li ref={row} className={cx("lg-row min-w-0 scroll-mt-4 scroll-mb-32 rounded-[18px] transition-opacity", pending && "opacity-50")}>
      <div className="flex min-h-[58px] items-center gap-3 py-2 pr-2 pl-3">
        <span className="lg-chip h-9 w-9 rounded-[11px]" style={tint(file.drive ? TONE.blue : TONE.pink)}>
          <Film size={17} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14.5px] font-medium text-ink" title={file.name}>
            {file.name}
          </span>
          <span className="block text-[13px] text-ink-2">{[formatBytes(file.size, t.lang), file.drive ? "Drive" : null].filter(Boolean).join(" · ")}</span>
        </span>
        {file.mine && !video.editing && (
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t(`Move or remove ${file.name}`, `Déplacer ou retirer ${file.name}`)} className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10 hover:text-ink", open ? "bg-white/10 text-ink" : "text-ink-2")}>
            <Ellipsis size={18} aria-hidden />
          </button>
        )}
      </div>
      {open && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] p-2.5">
          {others.length > 0 && <span className="w-full px-1 text-[13px] font-medium text-ink-2">{t("Move to", "Déplacer vers")}</span>}
          {others.map((v) => (
            <button key={v.id} type="button" disabled={pending} onClick={() => act(() => moveFootage(file.id, v.id))} title={v.title} className="flex h-9 max-w-full items-center gap-2 rounded-full bg-white/[0.08] pr-3.5 pl-1.5 text-[13.5px] font-medium text-ink hover:bg-white/[0.16]">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.14] text-[12.5px] font-semibold tabular-nums">{v.index + 1}</span>
              <span className="max-w-[180px] truncate">{v.title}</span>
            </button>
          ))}
          <button type="button" disabled={pending} onClick={() => act(() => removeFootage(file.id))} className="flex h-9 items-center gap-1.5 rounded-full bg-danger-soft px-3.5 text-[13.5px] font-medium text-danger hover:brightness-125">
            <Trash2 size={15} aria-hidden /> {t("Remove", "Retirer")}
          </button>
          {error && (
            <p role="alert" className="w-full px-1 text-[13px] text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

// ------------------------------------------------------------ the whole day, one folder per video

function DayPage({ videoId, videos, client, driveEmail, link: given, onSorted, onBack }: { videoId: string; videos: DropVideo[]; client: string; driveEmail: string; link: string; onSorted: () => void; onBack: () => void }) {
  const t = useT();
  const [link, setLink] = useState(given);
  const [day, setDay] = useState<DayRead | null>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const read = useCallback(
    (url: string) =>
      startTransition(async () => {
        const r = await readShootDay(videoId, url);
        setError(r.error ?? null);
        if (!r.folders) return;
        setDay(r);
        setChosen(Object.fromEntries(r.folders.map((f) => [f.id, f.videoId ?? ""])));
      }),
    [videoId],
  );
  // The link came from a video's page, where it turned out to hold the whole day: read at once.
  const asked = useRef(false);
  useEffect(() => {
    if (!given || asked.current) return;
    asked.current = true;
    read(given);
  }, [given, read]);

  const names = videos.map((v, i) => folderName(i, v.title));
  const back = (
    <button type="button" onClick={() => (day ? setDay(null) : onBack())} className={quietClass}>
      <ArrowLeft size={16} aria-hidden /> {t("Back", "Retour")}
    </button>
  );

  if (day?.folders) {
    const given = Object.values(chosen).filter(Boolean);
    const sort = () =>
      startTransition(async () => {
        const r = await sortShootDay(videoId, day.folders!.flatMap((f) => (chosen[f.id] ? [{ folderId: f.id, videoId: chosen[f.id] }] : [])));
        if (r.error) setError(r.error);
        else onSorted();
      });
    const into = new Set(given).size;
    return (
      <Room kicker={t("The whole day", "Toute la journée")} title={t("Each folder in its video", "Chaque dossier dans sa vidéo")}>
        <ul className="flex flex-col gap-2.5">
          {day.folders.map((f) => (
            <li key={f.id} className="lg flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[22px] p-3.5 pr-4" style={tint(chosen[f.id] ? "var(--success)" : TONE.orange)}>
              <span className="lg-chip h-12 w-12 rounded-[15px]" style={tint(TONE.blue)}>
                <FolderClosed size={22} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 basis-44">
                <span className="block truncate text-[16px] font-semibold text-ink" title={f.name}>
                  {f.name}
                </span>
                <span className="block text-[13.5px] text-ink-2">{[t(f.files === 1 ? "1 file" : `${f.files} files`, f.files === 1 ? "1 fichier" : `${f.files} fichiers`), formatBytes(f.bytes, t.lang)].filter(Boolean).join(" · ")}</span>
              </span>
              <ArrowRight size={18} className="shrink-0 text-ink-2 @max-[44rem]:hidden" aria-hidden />
              <Select aria-label={t(`Video for ${f.name}`, `Vidéo pour ${f.name}`)} value={chosen[f.id] ?? ""} onChange={(e) => setChosen({ ...chosen, [f.id]: e.target.value })} className="h-12 min-w-0 flex-1 basis-60 !rounded-full !pl-5 !text-[15px]">
                <option value="">{t("Not for this shoot", "Pas pour ce tournage")}</option>
                {videos.map((v, i) => (
                  <option key={v.id} value={v.id} disabled={v.editing}>
                    {i + 1}. {v.title}
                  </option>
                ))}
              </Select>
            </li>
          ))}
        </ul>
        {!!day.loose && <p className="text-[15px] text-warning">{t(day.loose === 1 ? "1 clip is in no video's folder: it is left out." : `${day.loose} clips are in no video's folder: they are left out.`, day.loose === 1 ? "1 clip n'est dans le dossier d'aucune vidéo : il est laissé de côté." : `${day.loose} clips ne sont dans le dossier d'aucune vidéo : ils sont laissés de côté.`)}</p>}
        {error && <Trouble>{error}</Trouble>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={sort} disabled={pending || !into} className={ctaClass()}>
            {pending ? t("Sorting…", "Rangement…") : into === 1 ? t("Put them in 1 video", "Ranger dans 1 vidéo") : t(`Put them in ${into} videos`, `Ranger dans ${into} vidéos`)}
          </button>
          {back}
        </div>
      </Room>
    );
  }

  return (
    <Room kicker={t("The whole day", "Toute la journée")} title={t("One folder per video", "Un dossier par vidéo")}>
      <div className="grid grid-cols-1 items-start gap-5 @min-[60rem]:grid-cols-2">
        <div className="lg rounded-[26px] p-5" style={tint(TONE.blue)}>
          <p className="flex items-center gap-3 text-[16px] font-semibold text-ink">
            <FolderOpen size={22} className="text-[#7db8f7]" aria-hidden /> <span className="min-w-0 truncate">{client}</span>
          </p>
          <ul className="mt-3 ml-[10px] flex flex-col border-l border-white/15 pl-4">
            {names.map((n) => (
              <li key={n} className="flex items-center gap-2.5 py-1">
                <FolderClosed size={18} className="shrink-0 text-[#7db8f7]" aria-hidden />
                <CopyLine text={n} />
              </li>
            ))}
          </ul>
        </div>
        <form
          className="flex flex-col items-start gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (link.trim() && !pending) read(link);
          }}
        >
          <CopyLine label={t("Share the folder with", "Partagez le dossier avec")} text={driveEmail} />
          <span className="relative w-full">
            <Link2 size={18} className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-ink-2" aria-hidden />
            <Input value={link} onChange={(e) => (setLink(e.target.value), setError(null))} type="url" inputMode="url" aria-label={t("Link of the day's folder", "Lien du dossier de la journée")} placeholder={t("Link of the day's folder", "Lien du dossier de la journée")} className="h-14 !rounded-full !pl-12 !text-[16px]" />
          </span>
          {error && <Trouble>{error}</Trouble>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending || !link.trim()} className={ctaClass()}>
              {pending ? t("Reading the folder…", "Lecture du dossier…") : t("Continue", "Continuer")}
            </button>
            {back}
          </div>
        </form>
      </div>
    </Room>
  );
}

function Room({ kicker, title, children }: { kicker: string; title: string; children: ReactNode }) {
  return (
    <section className="prod-page flex flex-col gap-6" aria-label={title}>
      <div className="flex flex-col gap-3">
        <p className="text-[15px] font-medium text-ink-2">{kicker}</p>
        <h2 className="prod-title is-wide text-ink">{title}</h2>
      </div>
      {children}
    </section>
  );
}

// ------------------------------------------------------------ everything is in

function End({ videos }: { videos: DropVideo[] }) {
  const t = useT();
  const files = videos.reduce((n, v) => n + v.files.length, 0);
  return (
    <section className="prod-page flex flex-col items-center gap-6 py-6 text-center">
      <div aria-hidden className="relative w-[min(250px,34vh)]">
        <div className="prod-orb">
          <i />
          <i />
          <i />
        </div>
        <span className="absolute inset-0 flex items-center justify-center text-white">
          <Check size={92} strokeWidth={2.6} style={{ filter: "drop-shadow(0 6px 18px rgba(0,0,0,.35))" }} />
        </span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <h2 className="prod-title is-wide text-ink">{t("Everything is in", "Tout est remis")}</h2>
        <p className="text-[17px] text-ink-2">
          {videos.length === 1 ? t("1 video", "1 vidéo") : t(`${videos.length} videos`, `${videos.length} vidéos`)}
          {files > 0 && ` · ${files === 1 ? t("1 file", "1 fichier") : t(`${files} files`, `${files} fichiers`)}`}
        </p>
      </div>
      <Link href="/shoots" className={ctaClass()}>
        {t("Back to the shoots", "Retour aux tournages")}
      </Link>
    </section>
  );
}
