"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Paperclip, Send } from "lucide-react";
import { Button, Input, Textarea, cx } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { contactEmails, sendContactEmail, type FileEmail } from "@/app/actions/mail";

// A contact's emails, from every teammate's Outlook: the newest first, each opening to its text,
// and a box to write to them from one's own mailbox.

export type MailSetup = "none" | "no_box" | "ready" | "signed_out";

export function EmailThread({ leadId, initial, setup, to, manager }: { leadId: string; initial: FileEmail[]; setup: MailSetup; to: string | null; manager: boolean }) {
  const t = useT();
  const [emails, setEmails] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  // The team's mailboxes are searched for this contact once the file is open.
  useEffect(() => {
    if (setup === "none") return;
    let live = true;
    contactEmails(leadId).then((list) => live && setEmails(list), () => {});
    return () => {
      live = false;
    };
  }, [leadId, setup]);

  const send = () =>
    start(async () => {
      setProblem(null);
      const answer = await sendContactEmail(leadId, subject, body);
      if ("error" in answer) return setProblem(answer.error);
      setEmails(answer.emails);
      setSubject("");
      setBody("");
      setWriting(false);
      setSent(true);
    });

  if (setup === "none") {
    return (
      <p className="px-5 pb-5 text-[13px] text-muted">
        {manager ? (
          <>
            {t("Link your team's Outlook to see emails here.", "Reliez l'Outlook de l'équipe pour voir les courriels ici.")}{" "}
            <Link href="/crm/mail" className="font-medium text-accent">
              {t("Set it up", "Configurer")}
            </Link>
          </>
        ) : (
          t("A studio manager can link the team's Outlook to see emails here.", "Un gestionnaire du studio peut relier l'Outlook de l'équipe pour voir les courriels ici.")
        )}
      </p>
    );
  }

  return (
    <div className="flex flex-col">
      {emails.length ? (
        <ul className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {emails.map((e) => {
            const shown = open === e.id;
            return (
              <li key={e.id}>
                <button type="button" onClick={() => setOpen(shown ? null : e.id)} aria-expanded={shown} className="flex w-full gap-3 px-5 py-3 text-left text-[13.5px] hover:bg-white/[0.03]">
                  {e.direction === "in" ? <ArrowDownLeft size={15} className="mt-0.5 shrink-0 text-success" aria-label={t("Received", "Reçu")} /> : <ArrowUpRight size={15} className="mt-0.5 shrink-0 text-accent" aria-label={t("Sent", "Envoyé")} />}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-ink">{e.subject || t("(no subject)", "(sans objet)")}</span>
                      {e.attachments > 0 && <Paperclip size={13} className="shrink-0 text-muted" aria-label={t("Attachment", "Pièce jointe")} />}
                    </span>
                    <span className={cx("mt-0.5 block text-ink-2", shown ? "whitespace-pre-line" : "line-clamp-2")}>{e.body || "—"}</span>
                    <span className="mt-0.5 block text-[12.5px] text-muted">{e.direction === "in" ? `${t("From", "De")} ${e.from}` : `${e.by ?? e.from} → ${e.to.join(", ")}`}</span>
                    {shown && e.link && (
                      <a href={e.link} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()} className="mt-1.5 inline-block text-[12.5px] font-medium text-accent">
                        {t("Open in Outlook", "Ouvrir dans Outlook")}
                      </a>
                    )}
                  </span>
                  <span className="shrink-0 text-[12.5px] text-muted">
                    <LocalDate value={e.sentAt} preset="short" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-5 pb-4 text-[13px] text-muted">{t("No emails with them yet.", "Aucun courriel avec ce contact pour l'instant.")}</p>
      )}

      <div className="border-t border-white/[0.06] p-4">
        {setup === "no_box" || setup === "signed_out" ? (
          <p className="text-[13px] text-ink-2">
            {setup === "signed_out" ? t("Your Outlook sign-in has ended.", "Votre connexion Outlook a pris fin.") : t("To write from here, connect your Outlook.", "Pour écrire d'ici, connectez votre Outlook.")}{" "}
            <a href={`/api/mail/start?from=${leadId}`} className="font-medium text-accent">
              {t("Connect my Outlook", "Connecter mon Outlook")}
            </a>
          </p>
        ) : !to ? (
          <p className="text-[13px] text-muted">{t("Add their email in Details to write to them.", "Ajoutez son courriel dans Coordonnées pour lui écrire.")}</p>
        ) : writing ? (
          <div className="flex flex-col gap-2">
            <p className="text-[12.5px] text-muted">
              {t("To", "À")} {to}
            </p>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t("Subject", "Objet")} maxLength={300} aria-label={t("Subject", "Objet")} />
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} placeholder={t("Your message", "Votre message")} aria-label={t("Message", "Message")} />
            {problem && (
              <p role="alert" className="text-[13px] text-danger">
                {problem}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={pending || !subject.trim() || !body.trim()} onClick={send}>
                <Send size={14} aria-hidden /> {pending ? t("Sending…", "Envoi…") : t("Send", "Envoyer")}
              </Button>
              <Button variant="ghost" disabled={pending} onClick={() => setWriting(false)}>
                {t("Cancel", "Annuler")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setSent(false);
                setWriting(true);
              }}
            >
              {t("Write an email", "Écrire un courriel")}
            </Button>
            {sent && (
              <span role="status" className="text-[13px] text-success">
                {t("Sent from your Outlook.", "Envoyé depuis votre Outlook.")}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
