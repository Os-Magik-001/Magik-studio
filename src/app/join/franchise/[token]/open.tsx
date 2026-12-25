"use client";

import { useEffect, useState } from "react";
import { ArrowRight, FileSignature, Package, Rocket } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/field";
import { useT } from "@/components/i18n";
import { Hello } from "@/components/setup/setup-frame";
import { Button, Input } from "@/components/ui";
import { markFranchiseLinkOpened, openFranchiseAccount } from "@/app/actions/franchise";

// A hello, then the account of whoever runs the franchise.
export function OpenFranchise({ token, name, contact, email, signedInAs }: { token: string; name: string; contact: string; email: string; signedInAs: string | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const first = contact.split(/\s+/)[0];
  useEffect(() => {
    markFranchiseLinkOpened(token).catch(() => {});
  }, [token]);

  if (!open) {
    const steps = [
      { icon: <FileSignature size={24} aria-hidden />, label: t("Your contract", "Votre contrat") },
      { icon: <Package size={24} aria-hidden />, label: t("Your packs", "Vos forfaits") },
      { icon: <Rocket size={24} aria-hidden />, label: t("The launch", "Le lancement") },
    ];
    return (
      <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
        <Hello word={t.lang === "fr" ? "bonjour" : "hello"} />
        <h1 className="animate-rise-in mt-2 font-display text-[34px] leading-tight font-bold tracking-tight text-ink [animation-delay:1.8s] sm:text-[42px]">
          {first ? t(`${first}, welcome to Magik.`, `${first}, bienvenue chez Magik.`) : t("Welcome to Magik.", "Bienvenue chez Magik.")}
        </h1>
        <p className="animate-rise-in mt-3 text-[18px] text-ink-2 [animation-delay:2s]">{t(`Here is the space of your franchise, ${name}.`, `Voici l'espace de votre franchise, ${name}.`)}</p>
        <ul className="animate-rise-in mt-8 flex flex-wrap justify-center gap-3 [animation-delay:2.1s]">
          {steps.map((s) => (
            <li key={s.label} className="lg-row flex w-[150px] flex-col items-center gap-3 rounded-[24px] p-5 text-[16px] font-medium text-ink">
              <span className="text-accent">{s.icon}</span>
              {s.label}
            </li>
          ))}
        </ul>
        <Button variant="primary" className="animate-rise-in mt-9 h-[54px] px-8 text-[17px] [animation-delay:2.2s]" onClick={() => setOpen(true)}>
          {t("Get started", "Commencer")} <ArrowRight size={19} aria-hidden />
        </Button>
      </div>
    );
  }
  return (
    <div className="animate-rise-in mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center py-4">
      <h1 className="font-display text-[32px] font-bold tracking-tight text-ink">{t("Create your account", "Créez votre compte")}</h1>
      {signedInAs && (
        <p className="mt-4 rounded-[14px] bg-warning-soft px-4 py-3 text-[15px] text-warning">
          {t(`You're signed in here as ${signedInAs}. This opens the new account instead.`, `Vous êtes connecté ici en tant que ${signedInAs}. Ceci ouvrira plutôt le nouveau compte.`)}
        </p>
      )}
      <ActionForm action={openFranchiseAccount} className="mt-7 flex flex-col gap-4 [&>p]:text-[15px]">
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="lang" value={t.lang} />
        <Field label={t("Your name", "Votre nom")}>
          <Input name="fullName" required defaultValue={contact} autoComplete="name" className="h-12" />
        </Field>
        <Field label={t("Email", "Courriel")}>
          <Input name="email" type="email" required defaultValue={email} autoComplete="email" className="h-12" />
        </Field>
        <Field label={t("Password", "Mot de passe")} hint={t("At least 8 characters.", "Au moins 8 caractères.")}>
          <Input name="password" type="password" required minLength={8} autoComplete="new-password" className="h-12" />
        </Field>
        <Field label={t("Confirm the password", "Confirmez le mot de passe")}>
          <Input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="h-12" />
        </Field>
        <div className="mt-3 flex items-center justify-between gap-3">
          <button type="button" onClick={() => setOpen(false)} className="text-[15px] text-muted hover:text-ink">
            {t("Back", "Retour")}
          </button>
          <SubmitButton pendingText={t("Opening your account…", "Ouverture de votre compte…")} className="h-12 px-7 text-[16px]">
            {t("Continue", "Continuer")} <ArrowRight size={18} aria-hidden />
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
