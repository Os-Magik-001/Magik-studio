"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ChevronDown, Sparkles } from "lucide-react";
import { useT } from "@/components/i18n";
import { cx } from "@/components/ui";
import { callTranscript } from "@/app/actions/phone";

export type CallRecordView = {
  id: string;
  state: "waiting" | "working" | "done" | "failed" | "none" | null;
  summary: string | null;
  // The recording can be played and downloaded here.
  playable: boolean;
  canRead: boolean;
};

// A recorded call in the contact's or the client's file: the summary for everyone, the copy of the
// recording and the whole conversation for whoever may hear it (mayHear).
export function CallRecord({ call }: { call: CallRecordView }) {
  const t = useT();
  const [lines, setLines] = useState<{ who: "seller" | "contact"; said: string }[] | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const points = call.summary?.split("\n").filter(Boolean) ?? [];
  const toggle = () => {
    setOpen((o) => !o);
    if (!lines) start(async () => setLines((await callTranscript(call.id)) ?? []));
  };
  return (
    <div className="mt-2 flex flex-col gap-2">
      {points.length > 0 && (
        <div className="rounded-[12px] bg-[rgb(var(--accent-rgb)/0.08)] px-3 py-2.5 shadow-[inset_0_0_0_1px_rgb(var(--accent-rgb)/0.2)]">
          <p className="mb-1 flex items-center gap-1.5 text-[14px] font-semibold tracking-wide text-accent uppercase">
            <Sparkles size={13} aria-hidden /> {t("Summary", "Résumé")}
          </p>
          <ul className="flex list-disc flex-col gap-0.5 pl-4 text-[16px] text-ink">
            {points.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {(call.state === "waiting" || call.state === "working") && <p className="text-[14px] text-muted">{t("Writing the summary…", "Résumé en cours…")}</p>}
      {call.state === "failed" && <p className="text-[14px] text-muted">{t("The summary couldn't be written. The conversation is below.", "Le résumé n'a pas pu être écrit. La conversation est plus bas.")}</p>}
      {call.playable && (
        <div className="flex items-center gap-2">
          <audio controls preload="none" src={`/api/phone/recording/${call.id}`} className="h-10 w-full max-w-[420px] min-w-0" aria-label={t("Call recording", "Enregistrement de l'appel")}>
            <track kind="captions" />
          </audio>
          <a href={`/api/phone/recording/${call.id}?download=1`} download title={t("Download the copy", "Télécharger la copie")} aria-label={t("Download the copy", "Télécharger la copie")} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.09] text-ink hover:bg-white/[0.16]">
            <ArrowDownToLine size={18} aria-hidden />
          </a>
        </div>
      )}
      {call.canRead && call.state !== "none" && call.state !== null && (
        <div>
          <button type="button" onClick={toggle} aria-expanded={open} className="inline-flex items-center gap-1 text-[14px] font-medium text-accent">
            {open ? t("Hide the conversation", "Masquer la conversation") : t("Read the conversation", "Lire la conversation")}
            <ChevronDown size={14} aria-hidden className={cx("transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <div className="mt-1.5 flex max-h-[320px] flex-col gap-1.5 overflow-y-auto rounded-[12px] bg-white/[0.04] p-3 text-[15px]">
              {pending && !lines && <p className="text-muted">{t("Loading…", "Chargement…")}</p>}
              {lines?.length === 0 && <p className="text-muted">{t("Nothing was heard on this call.", "Rien n'a été entendu sur cet appel.")}</p>}
              {lines?.map((l, i) => (
                <p key={i} className="leading-snug">
                  <span className={cx("font-medium", l.who === "seller" ? "text-accent" : "text-ink")}>{l.who === "seller" ? t("Caller", "Appelant") : t("Contact", "Contact")}
                    {t(":", " :")}
                  </span> <span className="text-ink-2">{l.said}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// While a summary is being written, the page looks again every ten seconds, for two minutes.
export function SummaryWatch() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > 12) return clearInterval(id);
      router.refresh();
    }, 10_000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
