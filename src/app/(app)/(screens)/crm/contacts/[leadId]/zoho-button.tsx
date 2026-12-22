"use client";

import { useState, useTransition } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/components/i18n";
import { sendContactToZoho } from "@/app/actions/zoho";

// "Send to Zoho" on a contact's file, with what Zoho answered, and the deal once it's there.
export function ZohoSend({ leadId, link, problem: was }: { leadId: string; link: string | null; problem: string | null }) {
  const t = useT();
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(was ? { ok: false, text: was } : null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const answer = await sendContactToZoho(leadId);
      setSaid(answer.ok ? { ok: true, text: answer.message ?? t("Sent to Zoho.", "Envoyé dans Zoho.") } : { ok: false, text: answer.error ?? t("Not sent.", "Pas envoyé.") });
    });
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={link ? "secondary" : "primary"} disabled={pending} onClick={send}>
          {pending ? t("Sending…", "Envoi…") : link ? t("Send again", "Renvoyer") : t("Send to Zoho", "Envoyer dans Zoho")}
        </Button>
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]">
            {t("Open the deal", "Ouvrir l'affaire")} <ExternalLink size={13} aria-hidden />
          </a>
        )}
      </div>
      {said && (
        <p role={said.ok ? "status" : "alert"} className={said.ok ? "text-[13px] text-success" : "text-[13px] text-danger"}>
          {said.text}
        </p>
      )}
    </div>
  );
}
