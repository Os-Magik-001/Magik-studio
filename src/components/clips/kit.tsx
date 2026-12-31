"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, LoaderCircle, RotateCcw, Send, Undo2, X } from "lucide-react";
import { filesToDownload, judgeClip, retryClip, retryProject, searchAgain, sendClips } from "@/app/actions/clips";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Button, Textarea, cx } from "@/components/ui";
import type { ActionResult } from "@/lib/action-result";

// The pieces the Mass clipping screens share.

function useSend() {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const send = (action: (prev: ActionResult, data: FormData) => Promise<ActionResult>, fields: Record<string, string>, then?: () => void) =>
    start(async () => {
      const data = new FormData();
      for (const [k, v] of Object.entries(fields)) data.set(k, v);
      const said = await action({}, data);
      setError(said.ok ? null : (said.error ?? null));
      if (said.ok) then?.();
    });
  return { busy, error, send };
}

// Keep or skip, on a clip's picture in the wall.
export function QuickJudge({ id, decision, name }: { id: string; decision: "new" | "kept" | "skipped"; name: string }) {
  const t = useT();
  const { busy, send } = useSend();
  const to = (d: "new" | "kept" | "skipped") => send(judgeClip, { clipId: id, decision: d });
  return (
    <div className="clip-judge" data-busy={busy || undefined}>
      <button type="button" disabled={busy} aria-pressed={decision === "skipped"} aria-label={`${t("Skip", "Écarter")} : ${name}`} title={t("Skip", "Écarter")} className={cx("clip-dot", decision === "skipped" && "is-no")} onClick={() => to(decision === "skipped" ? "new" : "skipped")}>
        <X size={21} strokeWidth={2.6} aria-hidden />
      </button>
      <button type="button" disabled={busy} aria-pressed={decision === "kept"} aria-label={`${t("Keep", "Garder")} : ${name}`} title={t("Keep", "Garder")} className={cx("clip-dot", decision === "kept" && "is-yes")} onClick={() => to(decision === "kept" ? "new" : "kept")}>
        <Check size={22} strokeWidth={2.8} aria-hidden />
      </button>
    </div>
  );
}

// Keep or skip in big, on the clip's own page: then the next one nobody has judged.
export function BigJudge({ id, decision, next }: { id: string; decision: "new" | "kept" | "skipped"; next: string | null }) {
  const t = useT();
  const router = useRouter();
  const { busy, error, send } = useSend();
  if (decision !== "new")
    return (
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={cx("inline-flex h-[54px] items-center gap-2.5 rounded-full px-6 text-[18px] font-semibold", decision === "kept" ? "bg-success/20 text-success" : "bg-white/[0.08] text-ink-2")}>
            {decision === "kept" ? <Check size={21} strokeWidth={2.6} aria-hidden /> : <X size={21} strokeWidth={2.6} aria-hidden />}
            {decision === "kept" ? t("Kept", "Gardé") : t("Skipped", "Écarté")}
          </span>
          <button type="button" className="crm-chip" disabled={busy} onClick={() => send(judgeClip, { clipId: id, decision: "new" })}>
            <Undo2 size={17} aria-hidden /> {t("Undo", "Annuler")}
          </button>
          {next && (
            <button type="button" className="crm-chip" onClick={() => router.push(next)}>
              {t("Next one", "Le suivant")}
            </button>
          )}
        </div>
        {error && <Wrong>{error}</Wrong>}
      </div>
    );
  const say = (d: "kept" | "skipped") => send(judgeClip, { clipId: id, decision: d }, () => next && router.push(next));
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="clip-big is-no" disabled={busy} onClick={() => say("skipped")}>
          <X size={25} strokeWidth={2.5} aria-hidden /> {t("Skip", "Écarter")}
        </button>
        <button type="button" className="clip-big is-yes" disabled={busy} onClick={() => say("kept")}>
          <Check size={26} strokeWidth={2.6} aria-hidden /> {t("Keep", "Garder")}
        </button>
      </div>
      {error && <Wrong>{error}</Wrong>}
    </div>
  );
}

const Wrong = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="mt-3 text-[16px] text-danger">
    {children}
  </p>
);

// What to do with the clips that were kept.
export function KeptBar({ projectId, kept, ready, sent, client }: { projectId: string; kept: number; ready: number; sent: number; client: string | null }) {
  const t = useT();
  const { busy, error, send } = useSend();
  const [fetching, setFetching] = useState(false);
  const waiting = kept - ready;
  const all = async () => {
    setFetching(true);
    const files = await filesToDownload(projectId).catch(() => []);
    // One after the other: a browser drops downloads asked for all at once.
    for (const f of files) {
      const a = document.createElement("a");
      a.href = f.url;
      a.download = "";
      a.click();
      await new Promise((r) => setTimeout(r, 900));
    }
    setFetching(false);
  };
  return (
    <div className="clip-bar">
      <span className="clip-bar-say">
        <span className="block text-[20px] font-semibold tracking-[-0.02em] text-ink">{kept === 1 ? t("1 clip kept", "1 clip gardé") : t(`${kept} clips kept`, `${kept} clips gardés`)}</span>
        <span className="flex items-center gap-2 text-[15.5px] text-muted">
          {waiting > 0 ? (
            <>
              <LoaderCircle size={15} className="animate-spin" aria-hidden /> {t(`${waiting} on the way in full quality`, `${waiting} en route, en pleine qualité`)}
            </>
          ) : sent >= kept ? (
            t("All in production", "Tous en production")
          ) : client ? (
            t(`For ${client}`, `Pour ${client}`)
          ) : (
            t("For the studio", "Pour le studio")
          )}
        </span>
      </span>
      <Button type="button" aria-label={t("Download", "Télécharger")} disabled={!ready || fetching} onClick={all}>
        {fetching ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Download size={18} aria-hidden />} <span className="clip-bar-word">{t("Download", "Télécharger")}</span>
      </Button>
      <Button type="button" variant="primary" className="max-sm:flex-1" disabled={busy || ready <= sent} onClick={() => send(sendClips, { projectId })}>
        <Send size={17} aria-hidden /> {busy ? t("Sending…", "Envoi…") : sent > 0 && ready <= sent ? t("In production", "En production") : t("Send to production", "Envoyer en production")}
      </Button>
      {error && (
        <p role="alert" className="basis-full text-[16px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function RetryButton({ kind, id }: { kind: "project" | "clip"; id: string }) {
  const t = useT();
  return (
    <ActionForm action={kind === "project" ? retryProject : retryClip}>
      <input type="hidden" name={kind === "project" ? "projectId" : "clipId"} value={id} />
      <SubmitButton pendingText={t("One moment…", "Un instant…")}>
        <RotateCcw size={17} aria-hidden /> {t("Try again", "Réessayer")}
      </SubmitButton>
    </ActionForm>
  );
}

// Nothing came out of a video: say what to look for, and it is searched again at once.
export function SearchAgain({ id, notes }: { id: string; notes: string }) {
  const t = useT();
  return (
    <ActionForm action={searchAgain} className="mx-auto mt-7 flex w-full max-w-[560px] flex-col gap-4 text-left">
      <input type="hidden" name="projectId" value={id} />
      <Textarea
        name="notes"
        rows={3}
        maxLength={2000}
        defaultValue={notes}
        aria-label={t("What should we look for?", "Que faut-il chercher ?")}
        placeholder={t("The subject, the story or the sentence you want", "Le sujet, l'histoire ou la phrase que vous voulez")}
        className="rounded-[20px]! p-4! text-[17px]! leading-relaxed!"
      />
      <SubmitButton className="self-center" pendingText={t("One moment…", "Un instant…")}>
        <RotateCcw size={17} aria-hidden /> {t("Search again", "Chercher encore")}
      </SubmitButton>
    </ActionForm>
  );
}
