"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, MessageSquare } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Textarea, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { outcomeName } from "@/lib/crm/types";
import { commentOnCall } from "@/app/actions/crm";

export type CallLine = {
  id: string;
  leadId: string;
  contact: string;
  business: string | null;
  caller: string;
  outcome: string;
  seconds: number;
  notes: string | null;
  at: string;
  canComment: boolean;
  comments: { id: string; author: string; mine: boolean; body: string; at: string }[];
};

const TONE: Record<string, "success" | "warning" | "neutral" | "danger" | "accent"> = { booked: "success", talked: "accent", call_back: "warning", not_interested: "danger", no_answer: "neutral", voicemail: "neutral", wrong_number: "neutral" };
const time = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60 ? `${seconds % 60} s` : ""}`.trim() : seconds ? `${seconds} s` : "");

// Every call, newest first. Open one for its notes and what was said about it; the manager
// comments on any call, a seller answers on their own.
export function CallLog({ lines, manager }: { lines: CallLine[]; manager: boolean }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="flex flex-col gap-2">
      {lines.map((c) => {
        const expanded = open === c.id;
        return (
          <li key={c.id} className="frost rounded-[16px]">
            <button type="button" onClick={() => setOpen(expanded ? null : c.id)} aria-expanded={expanded} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 text-left text-[13.5px]">
              {expanded ? <ChevronDown size={15} className="shrink-0 text-muted" aria-hidden /> : <ChevronRight size={15} className="shrink-0 text-muted" aria-hidden />}
              <span className="min-w-0 flex-1 basis-[200px]">
                <span className="block truncate font-semibold text-ink">
                  {c.contact} {c.business && c.business !== c.contact && <span className="font-normal text-muted">· {c.business}</span>}
                </span>
                {c.notes && !expanded && <span className="block truncate text-[12.5px] text-muted">{c.notes}</span>}
              </span>
              {manager && <span className="truncate text-[12.5px] text-ink-2 @min-[46rem]:w-[120px]">{c.caller}</span>}
              {c.comments.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[12.5px] text-accent">
                  <MessageSquare size={13} aria-hidden /> {c.comments.length}
                </span>
              )}
              <span className="text-[12.5px] text-muted tabular-nums @max-[46rem]:empty:hidden @min-[46rem]:w-[70px] @min-[46rem]:text-right">{time(c.seconds)}</span>
              <Badge tone={TONE[c.outcome] ?? "neutral"}>{t(outcomeName(c.outcome))}</Badge>
              <span className="text-[12.5px] text-muted @min-[46rem]:w-[96px] @min-[46rem]:text-right">
                <LocalDate value={c.at} preset="short" />
              </span>
            </button>
            {expanded && (
              <div className="flex flex-col gap-3 border-t border-white/[0.06] px-4 py-3.5">
                <p className="text-[13.5px] whitespace-pre-line text-ink-2">{c.notes || t("No notes on this call.", "Aucune note sur cet appel.")}</p>
                <Link href={`/crm/contacts/${c.leadId}`} className="self-start text-[13px] font-medium text-accent">
                  {t("Open", "Ouvrir")} {c.contact}
                </Link>
                {c.comments.length > 0 && (
                  <ul className="flex flex-col gap-2">
                    {c.comments.map((m) => (
                      <li key={m.id} className={cx("max-w-[640px] rounded-[12px] px-3.5 py-2.5 text-[13.5px]", m.mine ? "self-end bg-accent-soft" : "self-start bg-white/[0.06]")}>
                        <p className="text-[11.5px] text-muted">
                          {m.mine ? t("You", "Vous") : m.author} · <LocalDate value={m.at} preset="short" />
                        </p>
                        <p className="mt-0.5 whitespace-pre-line text-ink">{m.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
                {c.canComment && (
                  <ActionForm action={commentOnCall} resetOnSuccess className="flex flex-col gap-2">
                    <input type="hidden" name="callId" value={c.id} />
                    <Textarea name="body" rows={2} maxLength={2000} required aria-label={t("Your comment", "Votre commentaire")} placeholder={manager ? t("What was good, what to try next time.", "Ce qui était bien, quoi essayer la prochaine fois.") : t("Answer, or add what happened.", "Répondez, ou ajoutez ce qui s'est passé.")} />
                    <div>
                      <SubmitButton variant="secondary" size="sm" pendingText={t("Sending…", "Envoi…")}>
                        {manager ? t("Comment", "Commenter") : t("Answer", "Répondre")}
                      </SubmitButton>
                    </div>
                  </ActionForm>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
