"use client";

import { useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, buttonClass, cx } from "@/components/ui";
import { useDesktop } from "@/components/desktop/context";
import { useT } from "@/components/i18n";
import type { ActionResult } from "@/lib/action-result";

// The one way something is deleted for good: the button opens a short question that says what
// goes, and only its red button deletes. For the biggest things (a client) the name has to be
// typed first. Then every window that showed the thing closes.
//
// In a row of a list, put it last in a `flex flex-wrap` row: the question takes the line below.
export function DeleteButton({
  action,
  id,
  field,
  label,
  ask,
  typed,
  to,
  bin,
  yes,
  className,
}: {
  // Answers with ok, or why it couldn't. `data.gone`: what else went with it (ids, by comma).
  action: (prev: ActionResult, formData: FormData) => Promise<ActionResult>;
  id: string;
  // The name the action reads the id under.
  field: string;
  label: string;
  // What goes, in a line.
  ask: ReactNode;
  // What has to be typed to confirm.
  typed?: string;
  // Where its own page leads once it's gone.
  to?: string;
  // Only a bin, for a row in a list (the label is read aloud).
  bin?: boolean;
  // What the red button says when nothing is really deleted.
  yes?: string;
  className?: string;
}) {
  const t = useT();
  const router = useRouter();
  const desktop = useDesktop();
  const [open, setOpen] = useState(false);
  const asked = useId();

  if (!open) {
    return bin ? (
      <button type="button" onClick={() => setOpen(true)} aria-label={label} title={label} className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-danger", className)}>
        <Trash2 size={14} aria-hidden />
      </button>
    ) : (
      <button type="button" onClick={() => setOpen(true)} className={cx(buttonClass("ghost", "sm"), "text-danger! hover:bg-danger-soft!", className)}>
        <Trash2 size={14} aria-hidden /> {label}
      </button>
    );
  }

  return (
    <div role="group" aria-labelledby={asked} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setOpen(false))} className="w-full min-w-0 basis-full rounded-[14px] bg-danger-soft p-3.5 text-left">
      <ActionForm
        action={action}
        onSuccess={(r) => {
          // The windows on it close (this one too, if it's the thing's own), then the page left
          // in front is read again without it.
          desktop.forget([id, ...(r.data?.gone?.split(",") ?? [])].filter(Boolean), to);
          router.refresh();
        }}
        className="flex flex-col gap-3 [&>p]:mt-0"
      >
        <input type="hidden" name={field} value={id} />
        <div id={asked} className="text-[13px] leading-relaxed text-ink">
          {ask}
        </div>
        {typed && (
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-2">
            <span>
              {t("To confirm, type", "Pour confirmer, tapez")} <span className="font-semibold text-ink">{typed}</span>
            </span>
            <Input name="confirm" autoFocus autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} required />
          </label>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <SubmitButton variant="danger" size="sm" pendingText={t("Deleting…", "Suppression…")}>
            {yes ?? t("Delete for good", "Supprimer pour de bon")}
          </SubmitButton>
          <Button type="button" variant="ghost" size="sm" autoFocus={!typed} onClick={() => setOpen(false)}>
            {t("Keep it", "Garder")}
          </Button>
        </div>
      </ActionForm>
    </div>
  );
}
