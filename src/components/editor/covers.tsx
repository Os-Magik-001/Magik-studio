"use client";

import { useState, useTransition } from "react";
import { Camera, Check, Download, ImagePlus, Loader2, Type, Trash2 } from "lucide-react";
import { askThumbnails, pickThumbnail, removeThumbnail } from "@/app/actions/editor";
import { Button, Input, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import type { ActionResult } from "@/lib/action-result";
import type { EditorCover, EditorData } from "@/lib/editor-data";
import type { Player } from "./player";

// The video's covers: a few options the engine draws from its best frames. One is picked; its
// words can be rewritten, and any frame can become one.

export function Covers({ versionId, covers, job, player, fps, aspect }: { versionId: string; covers: EditorCover[]; job: EditorData["coverJob"]; player: Player; fps: number; aspect: string }) {
  const t = useT();
  const [ask, setAsk] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = job?.state === "busy";
  const shown = covers.find((c) => c.id === open) ?? covers.find((c) => c.picked) ?? covers[0] ?? null;

  const run = (action: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const res = await action();
      setError(res.error ?? null);
      if (!res.error) after?.();
    });
  const more = (atMs: number | null) => run(() => askThumbnails({ versionId, instructions: ask, atMs }), () => setAsk(""));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={busy || pending} onClick={() => more(Math.round((player.get() / fps) * 1000))} className="flex-1">
          <Camera size={14} aria-hidden /> {t("From this frame", "Avec cette image")}
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={busy || pending} onClick={() => more(null)} className="flex-1">
          <ImagePlus size={14} aria-hidden /> {covers.length ? t("More options", "D'autres options") : t("Create", "Créer")}
        </Button>
      </div>
      <Input value={ask} maxLength={2000} onChange={(e) => setAsk(e.target.value)} aria-label={t("An idea for the cover", "Une idée pour la miniature")} placeholder={t("An idea? (optional)", "Une idée ? (facultatif)")} />
      {busy && (
        <p className="lg-row flex items-center gap-2 rounded-[14px] px-3 py-2.5 text-[13px] text-ink-2" role="status">
          <Loader2 size={14} className="animate-spin text-accent" aria-hidden /> {t("Drawing the covers…", "Création des miniatures…")}
        </p>
      )}
      {(error ?? job?.error) && <p className="px-1 text-[12.5px] text-danger">{error ?? job?.error}</p>}

      {shown && (
        <CoverWords key={shown.id} cover={shown} disabled={busy || pending} onSet={(headline) => run(() => askThumbnails({ versionId: shown.versionId, baseId: shown.id, headline }))} onRemove={() => run(() => removeThumbnail(shown.id), () => setOpen(null))} />
      )}
      <ul className="grid grid-cols-2 gap-2.5">
        {covers.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              aria-pressed={c.picked}
              aria-label={c.headline || t("Cover", "Miniature")}
              disabled={pending}
              onClick={() => {
                setOpen(c.id);
                if (!c.picked) run(() => pickThumbnail(c.id));
              }}
              className={cx(
                "relative block w-full overflow-hidden rounded-[14px] bg-black transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5",
                c.picked ? "shadow-[0_0_0_2px_var(--accent),0_0_0_6px_rgb(var(--accent-rgb)/0.2)]" : "shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.2),0_12px_24px_-16px_rgba(0,0,0,0.9)]",
              )}
              style={{ aspectRatio: aspect.replace(":", " / ") }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed link to the studio's own file */}
              {c.url && <img src={c.url} alt="" loading="lazy" className="h-full w-full object-cover" />}
              {c.picked && (
                <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
                  <Check size={14} strokeWidth={3} aria-hidden />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CoverWords({ cover, disabled, onSet, onRemove }: { cover: EditorCover; disabled: boolean; onSet: (headline: string) => void; onRemove: () => void }) {
  const t = useT();
  const [words, setWords] = useState(cover.headline);
  const changed = words.trim() !== cover.headline;
  return (
    <div className="lg-row flex items-center gap-1.5 rounded-[14px] p-1.5 pl-3">
      <Type size={14} className="shrink-0 text-muted" aria-hidden />
      <input
        value={words}
        maxLength={120}
        onChange={(e) => setWords(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && changed && !disabled && onSet(words)}
        aria-label={t("Words on the cover", "Mots sur la miniature")}
        placeholder={t("No words", "Sans mots")}
        className="h-8 min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-muted"
      />
      {changed ? (
        <Button type="button" size="sm" variant="primary" disabled={disabled} onClick={() => onSet(words)}>
          {t("Set", "Appliquer")}
        </Button>
      ) : (
        <>
          {cover.download && (
            <a href={cover.download} aria-label={t("Download this cover", "Télécharger cette miniature")} className="grid size-8 place-items-center rounded-full text-ink-2 hover:bg-white/10 hover:text-ink">
              <Download size={15} aria-hidden />
            </a>
          )}
          <button type="button" disabled={disabled} onClick={onRemove} aria-label={t("Remove this cover", "Retirer cette miniature")} className="grid size-8 place-items-center rounded-full text-muted hover:bg-white/10 hover:text-danger">
            <Trash2 size={14} aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}
