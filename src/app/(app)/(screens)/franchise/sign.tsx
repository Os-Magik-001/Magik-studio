"use client";

import { ExternalLink } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/field";
import { useT } from "@/components/i18n";
import { Input, buttonClass, cx } from "@/components/ui";
import { askLaunch, putOffFranchiseStep, signFranchiseContract } from "@/app/actions/franchise";

// The franchise reads its contract, then signs it with its name.
export function SignForm({ url, path, name }: { url: string; path: string; name: string }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-7">
      <div>
        <a href={url} target="_blank" rel="noreferrer" className={cx(buttonClass("secondary"), "prod-cta")}>
          <ExternalLink size={19} aria-hidden /> {t("Read the contract", "Lire le contrat")}
        </a>
      </div>
      <ActionForm action={signFranchiseContract} className="flex flex-col gap-5 [&>p]:text-[16px]">
        <input type="hidden" name="contract" value={path} />
        <label className="flex items-center gap-3.5 text-[17px] text-ink">
          <input type="checkbox" name="agree" value="1" className="h-6 w-6 shrink-0 accent-[var(--accent)]" />
          <span className="text-[17px]!">{t("I've read it and I accept it", "Je l'ai lu et je l'accepte")}</span>
        </label>
        <Field label={t("Type your full name to sign", "Tapez votre nom complet pour signer")}>
          <Input name="signature" required autoComplete="name" placeholder={name} className="h-14 max-w-[420px] text-[20px]!" />
        </Field>
        <div>
          <SubmitButton className="prod-cta" pendingText={t("Signing…", "Signature…")}>
            {t("Sign", "Signer")}
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

// A step that can wait: "later", or back to it.
export function LaterButton({ step, undo }: { step: "payments" | "team"; undo?: boolean }) {
  const t = useT();
  return (
    <form action={putOffFranchiseStep}>
      <input type="hidden" name="step" value={step} />
      {undo && <input type="hidden" name="undo" value="1" />}
      <button type="submit" className={cx(buttonClass("ghost"), "prod-cta")}>
        {undo ? t("Do it now", "Le faire maintenant") : t("Later", "Plus tard")}
      </button>
    </form>
  );
}

// Tells the first studio that everything is done, when the last step was done elsewhere in the app.
export function AskLaunch() {
  const t = useT();
  return (
    <ActionForm action={askLaunch} className="flex flex-wrap items-center gap-3 [&>p]:mt-0 [&>p]:text-[16px]">
      <SubmitButton className="prod-cta" pendingText={t("Sending…", "Envoi…")}>
        {t("Tell Magik it's ready", "Dire à Magik que c'est prêt")}
      </SubmitButton>
    </ActionForm>
  );
}
