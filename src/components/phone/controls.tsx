"use client";

import { useState } from "react";
import { Grid3x3, Mic, MicOff, PhoneOff } from "lucide-react";
import { cx } from "@/components/ui";
import { useT } from "@/components/i18n";
import { hangUp, mute, press, useTalkTime, type PhoneCall } from "./store";

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// Where the call is, in a word or as the time talked.
export function CallState({ call }: { call: PhoneCall }) {
  const t = useT();
  const seconds = useTalkTime(call);
  if (call.phase === "opening") return <>{t("Connecting…", "Connexion…")}</>;
  if (call.phase === "ringing") return <>{t("Ringing…", "Ça sonne…")}</>;
  if (call.phase === "talking") return <span aria-label={t("Call time", "Durée de l'appel")}>{clock(seconds)}</span>;
  if (call.problem) return <>{typeof call.problem === "string" ? call.problem : t(call.problem)}</>;
  if (call.result === "busy") return <>{t("The line was busy", "La ligne était occupée")}</>;
  if (call.result === "failed") return <>{t("This number can't be reached", "Ce numéro est injoignable")}</>;
  if (call.result === "completed") return <>{t(`Call ended · ${clock(seconds)}`, `Appel terminé · ${clock(seconds)}`)}</>;
  if (call.result === "no_answer") return <>{t("No answer", "Pas de réponse")}</>;
  return <>{t("Call ended", "Appel terminé")}</>;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
const round = "flex h-11 w-11 items-center justify-center rounded-full active:scale-95";

// The keypad, for a menu or an extension.
export function Keypad() {
  const t = useT();
  return (
    <div className="grid basis-full grid-cols-3 gap-1.5" role="group" aria-label={t("Keypad", "Clavier")}>
      {KEYS.map((key) => (
        <button key={key} type="button" onClick={() => press(key)} className="h-12 rounded-[14px] bg-white/[0.1] text-[19px] font-medium text-ink hover:bg-white/[0.16] active:bg-white/[0.26]">
          {key}
        </button>
      ))}
    </div>
  );
}

// Mute, the keypad, hang up.
export function CallControls({ call }: { call: PhoneCall }) {
  const t = useT();
  const [keypad, setKeypad] = useState(false);
  const talking = call.phase === "talking";
  return (
    <>
      <div className="flex items-center gap-2">
        {talking && (
          <>
            <button type="button" aria-pressed={call.muted} aria-label={t("Mute", "Couper le micro")} title={t("Mute", "Couper le micro")} onClick={() => mute(!call.muted)} className={cx(round, call.muted ? "bg-white text-black" : "bg-white/[0.12] text-ink hover:bg-white/[0.18]")}>
              {call.muted ? <MicOff size={18} aria-hidden /> : <Mic size={18} aria-hidden />}
            </button>
            <button type="button" aria-expanded={keypad} aria-label={t("Keypad", "Clavier")} title={t("Keypad", "Clavier")} onClick={() => setKeypad(!keypad)} className={cx(round, keypad ? "bg-white text-black" : "bg-white/[0.12] text-ink hover:bg-white/[0.18]")}>
              <Grid3x3 size={18} aria-hidden />
            </button>
          </>
        )}
        <button type="button" aria-label={t("Hang up", "Raccrocher")} title={t("Hang up", "Raccrocher")} onClick={hangUp} className={cx(round, "bg-[#ff453a] text-white hover:brightness-110")}>
          <PhoneOff size={18} aria-hidden />
        </button>
      </div>
      {talking && keypad && <Keypad />}
    </>
  );
}
