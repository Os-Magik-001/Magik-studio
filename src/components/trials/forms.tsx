"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { changeTrial, retryTrial, savePlan, turnOnAccount } from "@/app/actions/trials";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Switch } from "@/components/switch";
import { Input, Textarea, cx } from "@/components/ui";
import { weekdayShort } from "@/lib/analytics/time";
import { CAPTION_MAX, captionFits } from "@/lib/trials/rules";

const BIG = "h-14 rounded-[18px]! px-5! text-[18px]!";
type After = "auto" | "manual";

function AfterChoice({ value, onChange }: { value: After; onChange: (v: After) => void }) {
  const t = useT();
  return (
    <fieldset>
      <legend className="mb-3 text-[17px] font-semibold text-ink">{t("If it does well", "S'il marche bien")}</legend>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" aria-pressed={value === "auto"} className={cx("crm-chip", value === "auto" && "is-on")} onClick={() => onChange("auto")}>
          {t("Instagram shows it to everyone", "Instagram le montre à tous")}
        </button>
        <button type="button" aria-pressed={value === "manual"} className={cx("crm-chip", value === "manual" && "is-on")} onClick={() => onChange("manual")}>
          {t("I decide", "Je décide")}
        </button>
      </div>
      <input type="hidden" name="graduation" value={value} />
    </fieldset>
  );
}

// The words, the hour and what comes after, while it hasn't gone.
export function ChangeForm({ ids, caption, day, time, graduation }: { ids: string[]; caption: string; day: string; time: string; graduation: After }) {
  const t = useT();
  const [words, setWords] = useState(caption);
  const [after, setAfter] = useState<After>(graduation);
  return (
    <ActionForm action={changeTrial} className="flex flex-col gap-6 [&>p]:mt-0! [&>p]:text-[16px]">
      {ids.map((id) => (
        <input key={id} type="hidden" name="trialId" value={id} />
      ))}
      <div className="flex flex-wrap gap-3">
        <Input type="date" name="day" defaultValue={day} required aria-label={t("Day", "Jour")} className={cx(BIG, "w-[210px]!")} />
        <Input type="time" name="time" defaultValue={time} required aria-label={t("Hour", "Heure")} className={cx(BIG, "w-[150px]!")} />
      </div>
      <div>
        <label htmlFor="trial-words" className="text-[17px] font-semibold text-ink">
          {t("Caption", "Légende")}
        </label>
        <Textarea id="trial-words" name="caption" rows={6} value={words} onChange={(e) => setWords(e.target.value)} className="mt-2.5 rounded-[20px]! p-4! text-[17px]! leading-relaxed!" />
        <p className={cx("mt-1.5 text-right text-[14px] tabular-nums", captionFits(words) ? "text-muted" : "text-danger")}>
          {words.length} / {CAPTION_MAX}
        </p>
      </div>
      <AfterChoice value={after} onChange={setAfter} />
      <div>
        <SubmitButton disabled={!captionFits(words)}>{t("Save", "Enregistrer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function RetryButton({ id }: { id: string }) {
  const t = useT();
  return (
    <ActionForm action={retryTrial}>
      <input type="hidden" name="trialId" value={id} />
      <SubmitButton pendingText={t("One moment…", "Un instant…")}>
        <RotateCcw size={17} aria-hidden /> {t("Try again", "Réessayer")}
      </SubmitButton>
    </ActionForm>
  );
}

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export function AutoForm({ accountId, plan, first }: { accountId: string; first: boolean; plan: { active: boolean; days: number[]; time: string; graduation: After } }) {
  const t = useT();
  const [on, setOn] = useState(plan.active);
  const [days, setDays] = useState(plan.days);
  const [after, setAfter] = useState<After>(plan.graduation);
  return (
    <ActionForm action={savePlan} className="flex flex-col [&>p]:text-[16px]">
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="active" value={on ? "1" : "0"} />
      {days.map((d) => (
        <input key={d} type="hidden" name="day" value={d} />
      ))}
      {/* Never turned on yet: the button at the end does it. */}
      {!first && (
        <div className="lg-row mb-8 flex items-center justify-between gap-5 rounded-[24px] p-5">
          <span className="text-[20px] font-semibold tracking-[-0.02em] text-ink">{on ? t("On", "Activé") : t("Off", "Désactivé")}</span>
          <span className="flex origin-right scale-[1.35]">
            <Switch checked={on} onChange={setOn} label={t("Automatic mode", "Mode automatique")} />
          </span>
        </div>
      )}
      <div className={cx("flex flex-col gap-8 transition-opacity", !on && "opacity-45")}>
        <fieldset>
          <legend className="mb-3 text-[17px] font-semibold text-ink">{t("Which days?", "Quels jours ?")}</legend>
          <div className="flex flex-wrap gap-2.5">
            {DAY_ORDER.map((d) => (
              <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))} className={cx("crm-chip min-w-[62px] px-3!", days.includes(d) && "is-on")}>
                {weekdayShort(d, t.lang)}
              </button>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="auto-time" className="mb-3 block text-[17px] font-semibold text-ink">
            {t("Around what time?", "Vers quelle heure ?")}
          </label>
          <Input id="auto-time" type="time" name="time" defaultValue={plan.time} required className={cx(BIG, "w-[150px]!")} />
        </div>
        <AfterChoice value={after} onChange={setAfter} />
      </div>
      <div className="mt-9">
        <SubmitButton className="prod-cta" disabled={!days.length}>
          {first ? t("Turn it on", "Activer") : t("Save", "Enregistrer")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function TurnOn({ id }: { id: string }) {
  const t = useT();
  return (
    <ActionForm action={turnOnAccount}>
      <input type="hidden" name="accountId" value={id} />
      <SubmitButton variant="secondary">{t("Use it", "Utiliser")}</SubmitButton>
    </ActionForm>
  );
}
