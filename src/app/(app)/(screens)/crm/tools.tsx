"use client";

import { useState, useTransition } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Input, Select } from "@/components/ui";
import { useT } from "@/components/i18n";
import { STAGES } from "@/lib/crm/types";
import { moveContact, setFollowUp } from "@/app/actions/crm";

// A link to copy or open (a seller's booking link).
export function CopyLink({ url }: { url: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t("Your booking link", "Votre lien de réservation")} className="h-9 min-w-0 flex-1 basis-[200px] font-mono text-[12.5px]" />
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(url).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.14]"
      >
        {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
      </button>
      <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.09] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.14]">
        <ExternalLink size={14} aria-hidden /> {t("Open", "Ouvrir")}
      </a>
    </div>
  );
}

// Where a contact stands, changed in place.
export function StageSelect({ leadId, stage, compact }: { leadId: string; stage: string; compact?: boolean }) {
  const t = useT();
  const [value, setValue] = useState(stage);
  const [pending, start] = useTransition();
  return (
    <Select
      aria-label={t("Where it stands", "Étape")}
      value={value}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        setValue(next);
        start(async () => {
          const answer = await moveContact(leadId, next);
          if (answer.error) setValue(stage);
        });
      }}
      className={compact ? "h-8 w-auto! text-[12.5px]" : "w-auto!"}
    >
      {STAGES.map((s) => (
        <option key={s.id} value={s.id}>
          {t(s.name)}
        </option>
      ))}
    </Select>
  );
}

const local = (iso: string | null) => (iso ? new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");

// When to call a contact next.
export function FollowUp({ leadId, at }: { leadId: string; at: string | null }) {
  const t = useT();
  const [value, setValue] = useState(() => local(at));
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const save = (next: string) =>
    start(async () => {
      const answer = await setFollowUp(leadId, next ? new Date(next).toISOString() : null);
      setNote(answer.error ?? (next ? t("Reminder set.", "Rappel prévu.") : t("Reminder removed.", "Rappel retiré.")));
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="datetime-local" aria-label={t("Call again on", "Rappeler le")} value={value} disabled={pending} onChange={(e) => setValue(e.target.value)} onBlur={() => value !== local(at) && save(value)} className="h-9 w-[210px]! text-[13px]" />
      {value && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setValue("");
            save("");
          }}
          className="text-[12.5px] text-muted hover:text-ink"
        >
          {t("Remove", "Retirer")}
        </button>
      )}
      {note && (
        <span role="status" className="text-[12.5px] text-muted">
          {note}
        </span>
      )}
    </div>
  );
}
