"use client";

import { useId, useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input } from "@/components/ui";
import { resetMemberPassword } from "@/app/actions/studio";
import { useT } from "@/components/i18n";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

function generatePassword(length = 14) {
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

// A visible (not masked) password box for the studio manager, who has to share it.
export function NewPasswordField({ label }: { label?: string }) {
  const t = useT();
  const [value, setValue] = useState("");
  const [copied, setCopied] = useState(false);
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-ink-2">
        {label ?? t("Temporary password", "Mot de passe temporaire")}
      </label>
      <div className="flex gap-2">
        <Input
          id={id}
          aria-describedby={`${id}-hint`}
          name="password"
          type="text"
          autoComplete="new-password"
          spellCheck={false}
          required
          minLength={8}
          maxLength={72}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setCopied(false);
          }}
          className="font-mono"
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setValue(generatePassword());
            setCopied(false);
          }}
        >
          {t("Generate", "Générer")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-label={t("Copy password", "Copier le mot de passe")}
          disabled={!value}
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </Button>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted">
        {t("At least 8 characters. Share it privately; they can change it in Settings.", "Au moins 8 caractères. Partagez-le en privé; la personne pourra le changer dans Réglages.")}
      </p>
    </div>
  );
}

export function ResetPasswordButton({ userId }: { userId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <KeyRound size={14} aria-hidden /> {t("Reset password", "Réinitialiser le mot de passe")}
      </Button>
    );
  }
  return (
    <ActionForm action={resetMemberPassword} className="flex flex-col gap-2">
      <input type="hidden" name="userId" value={userId} />
      <NewPasswordField label={t("New password", "Nouveau mot de passe")} />
      <div className="flex gap-2">
        <SubmitButton size="sm" pendingText={t("Saving…", "Enregistrement…")}>
          {t("Set password", "Définir le mot de passe")}
        </SubmitButton>
        <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t("Cancel", "Annuler")}
        </Button>
      </div>
    </ActionForm>
  );
}
