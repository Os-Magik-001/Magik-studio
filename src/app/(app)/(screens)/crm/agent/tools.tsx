"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { MessageCircleMore } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Textarea, cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { Switch } from "@/components/switch";
import { saveTextAgent, stopTextAgent, switchTextAgent } from "@/app/actions/text-agent";
import { readable } from "@/lib/phone/number";

// The agent's switch, in large, with what keeps it from working when something does.
export function AgentPower({ on, block, manager, number }: { on: boolean; block: "no_line" | "trial" | null; manager: boolean; number: string | null }) {
  const t = useT();
  const [checked, setChecked] = useState(on);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const [pending, start] = useTransition();
  const live = checked && !block;
  const change = (next: boolean) => {
    setChecked(next);
    start(async () => {
      const r = await switchTextAgent(next);
      if (r.error) setChecked(!next);
      setSaid(r.error ? { text: r.error, bad: true } : r.message ? { text: r.message, bad: false } : null);
    });
  };
  return (
    <section className="lg flex flex-col gap-4 rounded-[30px] px-6 py-6">
      <div className="flex items-center gap-5">
        <span aria-hidden className={cx("hidden h-[68px] w-[68px] shrink-0 items-center justify-center @min-[34rem]:flex rounded-full text-white transition-colors", live ? "bg-[#2ac552]" : "bg-white/[0.12]")}>
          <MessageCircleMore size={32} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[22px] leading-tight font-bold tracking-[-0.03em] text-balance text-ink @min-[40rem]:text-[26px]">{live ? t("It texts your new leads", "Il texte vos nouveaux leads") : t("Text each new lead", "Texter chaque nouveau lead")}</p>
          <p className="mt-1 text-[16px] text-ink-2 @min-[40rem]:text-[17px]">{live && number ? t(`From ${readable(number)}`, `Depuis le ${readable(number)}`) : t("A hello right away, then three reminders.", "Un bonjour tout de suite, puis trois rappels.")}</p>
        </div>
        {manager && (
          <span className="mr-1 origin-right scale-[1.35]">
            <Switch checked={checked} onChange={change} disabled={pending || (!!block && !checked)} label={t("Text each new lead", "Texter chaque nouveau lead")} />
          </span>
        )}
      </div>
      {block && (
        <p className="rounded-[18px] bg-white/[0.06] px-4 py-3 text-[16px] text-ink-2">
          {block === "no_line" ? t("It needs the studio's phone number.", "Il lui faut le numéro de téléphone du studio.") : t("The studio's Twilio account is a trial one: it can't text leads yet.", "Le compte Twilio du studio est un essai : il ne peut pas encore texter les leads.")}{" "}
          {manager && (
            <Link href="/crm/phone" className="font-medium text-accent">
              {t("Set it up", "Configurer")}
            </Link>
          )}
        </p>
      )}
      {!manager && !on && <p className="text-[16px] text-muted">{t("A studio manager switches it on.", "Un gestionnaire du studio l'active.")}</p>}
      {said && (
        <p role="status" className={cx("text-[16px]", said.bad ? "text-danger" : "text-success")}>
          {said.text}
        </p>
      )}
    </section>
  );
}

export function OfferForm({ offer, link, hasLink }: { offer: string; link: boolean; hasLink: boolean }) {
  const t = useT();
  const [withLink, setWithLink] = useState(link);
  return (
    <ActionForm action={saveTextAgent} className="mt-3 flex flex-col gap-4">
      <Textarea name="offer" rows={3} maxLength={600} defaultValue={offer} placeholder={t("E.g. Monthly video content for clinics.", "Ex. : du contenu vidéo mensuel pour les cliniques.")} aria-label={t("What you offer", "Ce que vous offrez")} />
      <div className="flex items-center justify-between gap-4">
        <span className="text-[16px] text-ink">
          {t("Add your booking link", "Ajouter votre lien de réservation")}
          {!hasLink && (
            <Link href="/crm/booking" className="block text-[15px] font-medium text-accent">
              {t("Open your calendar first", "Ouvrez d'abord votre calendrier")}
            </Link>
          )}
        </span>
        <input type="hidden" name="link" value={withLink ? "on" : ""} />
        <Switch checked={withLink} onChange={setWithLink} label={t("Add your booking link", "Ajouter votre lien de réservation")} />
      </div>
      <SubmitButton className="self-start" pendingText={t("Saving…", "Enregistrement…")}>
        {t("Save", "Enregistrer")}
      </SubmitButton>
    </ActionForm>
  );
}

// No more texts to this lead.
export function StopLead({ id }: { id: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => void (await stopTextAgent(id)))} className="crm-chip">
      {t("Stop", "Arrêter")}
    </button>
  );
}
