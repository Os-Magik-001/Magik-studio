"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Voicemail } from "lucide-react";
import { cx } from "@/components/ui";
import { useHydrated } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { callScript, type ScriptFacts, type Tongue } from "@/lib/crm/script";

// What to say, one line at a time in large type, to read while talking: tap for the next one.
// In English or in French, and the message to leave when nobody picks up.
export function ScriptReader({ facts, first }: { facts: ScriptFacts; first: Tongue }) {
  const t = useT();
  const [tongue, setTongue] = useState<Tongue>(first);
  const [at, setAt] = useState(0);
  const [mail, setMail] = useState(false);
  // Times in it are the caller's own: written once the page runs in their browser.
  const ready = useHydrated();
  if (!ready) return <section className="lg crm-pane min-h-[230px]" aria-hidden />;
  const script = callScript(facts, tongue);
  const step = script.steps[Math.min(at, script.steps.length - 1)];
  const next = script.steps[at + 1] ?? null;
  return (
    <section className="lg crm-pane" aria-label={t("Call script", "Script d'appel")}>
      <div className="flex items-center gap-2.5">
        <h2 className="crm-h2 mr-auto">{t("What to say", "Quoi dire")}</h2>
        <button type="button" aria-pressed={mail} onClick={() => setMail(!mail)} className={cx("crm-chip", mail && "is-on")}>
          <Voicemail size={18} aria-hidden /> <span className="@max-[30rem]:sr-only">{t("Voicemail", "Message vocal")}</span>
        </button>
        <div className="crm-seg" role="radiogroup" aria-label={t("Language of the script", "Langue du script")}>
          {(["en", "fr"] as const).map((code) => (
            <button key={code} type="button" role="radio" aria-checked={tongue === code} onClick={() => setTongue(code)} className={cx("uppercase", tongue === code && "is-on")}>
              {code}
            </button>
          ))}
        </div>
      </div>
      {mail ? (
        <p className="crm-say mt-4">{script.voicemail}</p>
      ) : (
        <>
          <div className="mt-4 flex gap-1.5" aria-hidden>
            {script.steps.map((s, i) => (
              <button key={s.label} type="button" tabIndex={-1} onClick={() => setAt(i)} className="flex h-5 flex-1 items-center">
                <span className={cx("h-[5px] w-full rounded-full transition-colors", i <= at ? "bg-accent" : "bg-white/[0.14]")} />
              </button>
            ))}
          </div>
          <div key={`${tongue}${at}`} className="animate-fade-in" aria-live="polite">
            <p className="mt-2 text-[15px] font-semibold text-accent">{step.label}</p>
            <p className="crm-say mt-1.5">{step.say}</p>
          </div>
          <div className="mt-5 flex items-center gap-2.5">
            <button type="button" disabled={!at} onClick={() => setAt(at - 1)} aria-label={t("Previous line", "Phrase précédente")} className="crm-round">
              <ChevronLeft size={22} aria-hidden />
            </button>
            <button type="button" onClick={() => setAt(next ? at + 1 : 0)} className="crm-next">
              <span className="truncate">{next ? next.label : t("Back to the start", "Revenir au début")}</span>
              {next && <ChevronRight size={20} className="shrink-0" aria-hidden />}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
