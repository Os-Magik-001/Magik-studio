"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, Share2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { useBrand } from "@/components/brand";
import { LEAD_STATUS } from "@/lib/lead-quiz";
import { updateLead } from "@/app/actions/leads";
import { useT } from "@/components/i18n";

// The studio's quiz link, to copy, open or share (in a bio, an ad, a message).
export function QuizLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const brand = useBrand();
  const t = useT();
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t("Your quiz link", "Lien de votre questionnaire")} className="font-mono text-[13px]" />
        <Button variant="primary" onClick={copy}>
          {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? t("Copied", "Copié") : t("Copy", "Copier")}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]">
          <ExternalLink size={14} aria-hidden /> {t("Open the quiz", "Ouvrir le questionnaire")}
        </a>
        <a href={`${url}?lang=fr`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 text-[13px] font-medium text-ink hover:bg-white/[0.13]">
          {t("In French", "En français")}
        </a>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (navigator.share) navigator.share({ title: brand.studio, url }).catch(() => {});
            else copy();
          }}
        >
          <Share2 size={14} aria-hidden /> {t("Share", "Partager")}
        </Button>
      </div>
    </div>
  );
}

// Where the lead stands with sales, and their notes.
export function LeadFollowUp({ leadId, status, notes }: { leadId: string; status: string; notes: string | null }) {
  const t = useT();
  return (
    <ActionForm action={updateLead} className="flex flex-col gap-3.5">
      <input type="hidden" name="leadId" value={leadId} />
      <Field label={t("Where it stands", "Où il en est")}>
        <Select name="status" defaultValue={status}>
          {Object.entries(LEAD_STATUS).map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("Notes", "Notes")}>
        <Textarea name="notes" rows={4} maxLength={4000} defaultValue={notes ?? ""} placeholder={t("What was said, what comes next.", "Ce qui s'est dit, la suite.")} />
      </Field>
      <div>
        <SubmitButton variant="secondary" pendingText={t("Saving…", "Enregistrement…")}>
          {t("Save", "Enregistrer")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
