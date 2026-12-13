"use client";

import { Search, Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input, Textarea } from "@/components/ui";
import { useT } from "@/components/i18n";
import { QUESTIONS, type Answers } from "@/lib/questionnaire";
import { requestTrendResearch, runBrandStrategist, saveQuestionnaire } from "@/app/actions/agents";

export function QuestionnaireForm({ clientId, answers, submitLabel }: { clientId?: string; answers: Answers; submitLabel?: string }) {
  const t = useT();
  return (
    <ActionForm action={saveQuestionnaire} className="grid gap-4 @min-[40rem]:grid-cols-2">
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      {QUESTIONS.map((q) => (
        <Field key={q.key} label={t(q.label)} hint={t(q.hint)} className={q.rows > 1 ? "@min-[40rem]:col-span-2" : undefined}>
          {q.rows > 1 ? <Textarea name={q.key} rows={q.rows} defaultValue={answers[q.key] ?? ""} /> : <Input name={q.key} defaultValue={answers[q.key] ?? ""} />}
        </Field>
      ))}
      <div className="@min-[40rem]:col-span-2">
        <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{submitLabel ?? t("Save answers", "Enregistrer les réponses")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function StrategistButton({ clientId, again }: { clientId: string; again: boolean }) {
  const t = useT();
  return (
    <ActionForm action={runBrandStrategist}>
      <input type="hidden" name="clientId" value={clientId} />
      <SubmitButton pendingText={t("The strategist is working (about a minute)…", "Le stratège travaille (environ une minute)…")}>
        <Sparkles size={14} aria-hidden /> {again ? t("Run the strategist again", "Relancer le stratège") : t("Run the brand strategist", "Lancer le stratège de marque")}
      </SubmitButton>
    </ActionForm>
  );
}

export function ResearchForm({ clientId, hashtags, accounts, disabled }: { clientId: string; hashtags: string; accounts: string; disabled?: string }) {
  const t = useT();
  return (
    <ActionForm action={requestTrendResearch} className="flex flex-col gap-3">
      <input type="hidden" name="clientId" value={clientId} />
      <div className="grid gap-3 @min-[40rem]:grid-cols-2">
        <Field label={t("Hashtags", "Mots-clics")} hint={t("Up to 4, separated by spaces.", "Jusqu'à 4, séparés par des espaces.")}>
          <Input name="hashtags" defaultValue={hashtags} placeholder="barbershop fade barberlife" />
        </Field>
        <Field label={t("Accounts", "Comptes")} hint={t("Up to 4 usernames to study.", "Jusqu'à 4 comptes à étudier.")}>
          <Input name="accounts" defaultValue={accounts} placeholder="creator1 creator2" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText={t("Queuing…", "Mise en file…")}>
          <Search size={14} aria-hidden /> {t("Find the viral reels", "Trouver les vidéos virales")}
        </SubmitButton>
        {disabled && <span className="text-xs text-muted">{disabled}</span>}
      </div>
    </ActionForm>
  );
}
