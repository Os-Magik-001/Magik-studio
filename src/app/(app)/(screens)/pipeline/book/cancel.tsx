"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, buttonClass, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { cancelShootBooking } from "@/app/actions/shoot-booking";

// Calls off a shoot the client booked, after one question. The videographer is told.
export function CancelShoot({ shootId, crew }: { shootId: string; crew: string | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={cx(buttonClass("ghost", "sm"), "text-danger! hover:bg-danger-soft!")}>
        {t("Cancel", "Annuler")}
      </button>
    );
  }
  return (
    <div className="w-full min-w-0 basis-full rounded-[14px] bg-danger-soft p-3.5">
      <ActionForm action={cancelShootBooking} className="flex flex-col gap-3">
        <input type="hidden" name="shootId" value={shootId} />
        <p className="text-[13px] text-ink">
          {crew ? t(`Cancel this shoot? ${crew} will be told.`, `Annuler ce tournage ? ${crew} sera averti.`) : t("Cancel this shoot? The studio will be told.", "Annuler ce tournage ? Le studio sera averti.")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton variant="danger" size="sm" pendingText={t("Cancelling…", "Annulation…")}>
            {t("Yes, cancel it", "Oui, annuler")}
          </SubmitButton>
          <Button type="button" variant="ghost" size="sm" autoFocus onClick={() => setOpen(false)}>
            {t("Keep it", "Garder")}
          </Button>
        </div>
      </ActionForm>
    </div>
  );
}
