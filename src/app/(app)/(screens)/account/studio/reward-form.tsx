"use client";

import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input } from "@/components/ui";
import { Field } from "@/components/field";
import { saveReferralReward } from "@/app/actions/referrals";
import { useT } from "@/components/i18n";

export function ReferralRewardForm({ reward }: { reward: number }) {
  const t = useT();
  return (
    <ActionForm action={saveReferralReward} className="flex flex-wrap items-end gap-3">
      <Field label={t("Credits for each signed referral", "Crédits par parrainage signé")}>
        <Input name="reward" type="number" min={0} max={100000} step={1} defaultValue={reward} className="w-40" />
      </Field>
      <SubmitButton variant="secondary">{t("Save", "Enregistrer")}</SubmitButton>
    </ActionForm>
  );
}
