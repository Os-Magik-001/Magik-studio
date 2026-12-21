"use client";

import { useState } from "react";
import { AlertCircle, Smartphone } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Card, Input, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { changeCell, saveCell } from "@/app/actions/cells";

// Texts on one's own cell (CRM › Texts): the contacts' texts come to the person's cell from the
// studio's number, and replying there answers the contact. Off (a number to type), on, or paused.
export function CellCard({ cell, suggested, problem }: { cell: { number: string; active: boolean } | null; suggested: string; problem: string | null }) {
  const t = useT();
  const [editing, setEditing] = useState(!cell);
  const [sent, setSent] = useState(false);
  const on = !!cell?.active && !editing;

  return (
    <Card className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap items-start gap-3.5">
        <span aria-hidden className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", on ? "bg-success/20 text-success" : "bg-accent/20 text-accent")}>
          <Smartphone size={18} />
        </span>
        <div className="min-w-0 flex-1">
          {editing || !cell ? (
            <>
              <p className="text-[14.5px] font-semibold text-ink">{t("Get the texts on your cell", "Recevez les textos sur votre cell")}</p>
              <p className="mt-0.5 text-[13px] text-muted">{t("Reply straight from your cell. The contact still sees the studio's number.", "Répondez directement de votre cell. Le contact voit toujours le numéro du studio.")}</p>
            </>
          ) : cell.active ? (
            <>
              <p className="flex flex-wrap items-baseline gap-x-2 text-[14.5px] font-semibold text-ink">
                {t("On your cell", "Sur votre cell")}
                <span className="font-medium text-ink-2 tabular-nums">{cell.number}</span>
              </p>
              <p className="mt-0.5 text-[13px] text-ink-2">{t("Your contacts' texts come to your cell. To answer, reply to the text.", "Les textos de vos contacts arrivent sur votre cell. Pour répondre, répondez au texto.")}</p>
              <p className="mt-1 text-[12.5px] text-muted">{t("To text another contact: # and their last 4 digits, then the message. E.g. #1234 Hello!", "Pour écrire à un autre contact : # et ses 4 derniers chiffres, puis le message. Ex. : #1234 Bonjour!")}</p>
            </>
          ) : (
            <>
              <p className="flex flex-wrap items-baseline gap-x-2 text-[14.5px] font-semibold text-ink">
                {t("On your cell: paused", "Sur votre cell : en pause")}
                <span className="font-medium text-muted tabular-nums">{cell.number}</span>
              </p>
              <p className="mt-0.5 text-[13px] text-muted">{t("The texts stay in the CRM.", "Les textos restent dans le CRM.")}</p>
            </>
          )}
        </div>
        {cell && !editing && (
          <ActionForm action={changeCell} className="flex flex-wrap items-center gap-1.5 [&>p]:basis-full [&>p]:text-right">
            {cell.active ? (
              <SubmitButton name="do" value="pause" variant="secondary" size="sm" pendingText={t("Pausing…", "Pause…")}>
                {t("Pause", "Mettre en pause")}
              </SubmitButton>
            ) : (
              <SubmitButton name="do" value="resume" size="sm" pendingText={t("Starting…", "Reprise…")}>
                {t("Start again", "Reprendre")}
              </SubmitButton>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={() => (setEditing(true), setSent(false))}>
              {t("Change", "Changer")}
            </Button>
            <SubmitButton name="do" value="remove" variant="ghost" size="sm" pendingText={t("Removing…", "Retrait…")}>
              {t("Remove", "Retirer")}
            </SubmitButton>
          </ActionForm>
        )}
      </div>

      {editing || !cell ? (
        <ActionForm action={saveCell} onSuccess={() => (setEditing(false), setSent(true))} className="pl-[50px]">
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="cell-number">
              {t("Your cell number", "Votre numéro de cell")}
            </label>
            <Input id="cell-number" name="cell" type="tel" inputMode="tel" autoComplete="tel" defaultValue={cell?.number ?? suggested} placeholder="514 555-0199" className="max-w-[220px] tabular-nums" />
            <SubmitButton size="sm" pendingText={t("Sending a text…", "Envoi d'un texto…")}>
              {t("Turn on", "Activer")}
            </SubmitButton>
            {cell && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)}>
                {t("Cancel", "Annuler")}
              </Button>
            )}
          </div>
        </ActionForm>
      ) : sent ? (
        <p role="status" className="pl-[50px] text-[13px] text-success">
          {t("Done. A text is on its way to your cell: save that number in your contacts.", "C'est fait. Un texto s'en va vers votre cell : enregistrez ce numéro dans vos contacts.")}
        </p>
      ) : null}

      {problem && cell?.active && !editing && (
        <p className="flex items-start gap-1.5 pl-[50px] text-[13px] leading-snug text-danger">
          <AlertCircle size={14} aria-hidden className="mt-0.5 shrink-0" />
          <span>
            {t("The last text couldn't reach your cell:", "Le dernier texto n'a pas pu partir vers votre cell :")} {problem}
          </span>
        </p>
      )}
    </Card>
  );
}
