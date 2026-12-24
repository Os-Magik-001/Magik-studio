"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, ExternalLink, FlaskConical } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Click, Field, Hint, Open, Step } from "@/components/setup-steps";
import { Switch } from "@/components/switch";
import { LinkButton } from "@/components/ui";
import { useT } from "@/components/i18n";
import { linkStripe, setCardRequired, unlinkStripe } from "@/app/actions/pay";

// Linking the studio's Stripe account: one key to make there and paste here. The rest is set up
// by the app.

export function StripeGuide({ replacing }: { replacing: boolean }) {
  const t = useT();
  const router = useRouter();
  return (
    <section className="lg rounded-[30px] p-6 @min-[40rem]:p-8">
      <div className="mb-7 flex items-center gap-4">
        <span className="lg-chip h-14 w-14 rounded-[17px]" style={{ "--tint": "#635bff" } as React.CSSProperties}>
          <CreditCard size={27} aria-hidden />
        </span>
        <div>
          <h2 className="text-[23px] leading-tight font-semibold tracking-[-0.015em] text-ink">{t("Your clients pay by card", "Vos clients paient par carte")}</h2>
          <p className="mt-0.5 text-[15.5px] text-muted">{t("The money goes straight to your Stripe account.", "L'argent va directement dans votre compte Stripe.")}</p>
        </div>
      </div>
      <ActionForm action={linkStripe} onSuccess={() => router.replace("/onboarding/payments")} className="[&>p[role=alert]]:ml-11 [&>p[role=alert]]:text-[16px]">
        <ol className="flex flex-col gap-6 [&>li>div>p:first-child]:text-[17px]">
          <Step n={1} title={t("Open your Stripe keys", "Ouvrez vos clés Stripe")}>
            <Hint>{t("No account yet? Stripe opens one for you there: it's free.", "Pas encore de compte ? Stripe vous en ouvre un au même endroit : c'est gratuit.")}</Hint>
            <div>
              <Open href="https://dashboard.stripe.com/apikeys">{t("Open Stripe", "Ouvrir Stripe")}</Open>
            </div>
          </Step>
          <Step n={2} title={t("Create a key", "Créez une clé")}>
            <Hint>
              <Click>Create secret key</Click>
            </Hint>
          </Step>
          <Step n={3} title={t("Choose what it may do", "Choisissez ce qu'elle peut faire")}>
            <Hint>
              <Click>Full access (except sensitive permissions)</Click>
            </Hint>
            <Hint>{t("It takes payments. It can't send your money out.", "Elle prend les paiements. Elle ne peut pas sortir votre argent.")}</Hint>
          </Step>
          <Step n={4} title={t("Copy the key and paste it here", "Copiez la clé et collez-la ici")}>
            <Field name="key" label={t("Stripe key", "Clé Stripe")} placeholder="rk_live_…" secret />
            <div className="flex flex-wrap gap-2">
              <SubmitButton pendingText={t("Checking with Stripe…", "Vérification avec Stripe…")}>{t("Link Stripe", "Relier Stripe")}</SubmitButton>
              {replacing && (
                <LinkButton href="/onboarding/payments" variant="ghost">
                  {t("Back", "Retour")}
                </LinkButton>
              )}
            </div>
          </Step>
        </ol>
      </ActionForm>
    </section>
  );
}

export function StripeAccount({ name, live, ready, cardRequired }: { name: string | null; live: boolean; ready: boolean | null; cardRequired: boolean }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [required, setRequired] = useOptimistic(cardRequired);
  return (
    <section className="lg rounded-[26px] p-5" style={{ "--tint": "#635bff" } as React.CSSProperties}>
      <div className="flex flex-wrap items-center gap-4">
        <span className="lg-chip h-12 w-12 rounded-[15px]" style={{ "--tint": "#635bff" } as React.CSSProperties}>
          <CreditCard size={23} aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-[180px]">
          <h2 className="truncate text-[19px] font-semibold tracking-[-0.01em] text-ink">{name ?? "Stripe"}</h2>
          <p className="text-[14.5px] text-muted">{live ? t("Linked to Stripe", "Relié à Stripe") : t("Linked, in test mode", "Relié, en mode test")}</p>
        </div>
        <a href={live ? "https://dashboard.stripe.com/payments" : "https://dashboard.stripe.com/test/payments"} target="_blank" rel="noreferrer" className="inline-flex h-[38px] items-center gap-1.5 rounded-full bg-white/[0.085] px-5 text-[14px] font-medium text-ink hover:bg-white/[0.14]">
          {t("My money", "Mon argent")} <ExternalLink size={14} aria-hidden />
        </a>
      </div>
      {!live && (
        <p role="status" className="mt-4 flex items-start gap-3 rounded-[16px] bg-warning-soft px-4 py-3 text-[15px] text-warning">
          <FlaskConical size={19} aria-hidden className="mt-0.5 shrink-0" />
          {t("No real money moves. Only the clients you ask see the card. When you're ready, paste your live key.", "Aucun argent réel ne bouge. Seuls les clients à qui vous la demandez voient la carte. Quand vous serez prêt, collez votre clé réelle.")}
        </p>
      )}
      {live && ready === false && (
        <p role="status" className="mt-4 rounded-[16px] bg-warning-soft px-4 py-3 text-[15px] text-warning">
          {t("Stripe still needs something from you before you can charge.", "Stripe attend encore quelque chose de vous avant les premiers prélèvements.")}{" "}
          <a href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
            {t("Finish in Stripe", "Terminer dans Stripe")}
          </a>
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-white/[0.07] pt-4">
        <span className="flex items-center gap-3 text-[15.5px] text-ink">
          <Switch
            checked={required}
            disabled={pending}
            label={t("New clients have to give their card", "Les nouveaux clients doivent mettre leur carte")}
            onChange={(on) =>
              startTransition(async () => {
                setRequired(on);
                await setCardRequired(on);
              })
            }
          />
          {t("New clients have to give their card", "Les nouveaux clients doivent mettre leur carte")}
        </span>
        <span className="flex items-center gap-1">
          <LinkButton href="/onboarding/payments?change=key" variant="ghost" size="sm">
            {t("Change the key", "Changer la clé")}
          </LinkButton>
          <ActionForm action={unlinkStripe} className="[&>p]:basis-full">
            <SubmitButton variant="ghost" size="sm" pendingText={t("Unlinking…", "Retrait…")}>
              {t("Unlink", "Délier")}
            </SubmitButton>
          </ActionForm>
        </span>
      </div>
    </section>
  );
}
