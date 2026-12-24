"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { Textarea } from "@/components/ui";
import { useT } from "@/components/i18n";
import { passOn } from "@/app/actions/service";

// What the client says on the phone, sent to the team. While a script or a cut waits for them, it
// asks for the changes in their place; otherwise it is a word about the video. `ask`: what waits.
export function PassOn({ videoId, ask }: { videoId: string; ask: "script" | "cut" | null }) {
  const t = useT();
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const answer = await passOn(videoId, ask, note);
      if (answer.error) return setError(answer.error);
      setError(null);
      setNote("");
      setSent(true);
    });
  return (
    <section className="lg crm-pane" aria-labelledby="pass">
      <h2 id="pass" className="crm-h2">
        {ask ? t("The client wants changes?", "Le client veut des changements ?") : t("A word for the team", "Un mot pour l'équipe")}
      </h2>
      {sent && (
        <p role="status" className="mt-3 flex items-center gap-2 text-[16px] font-medium text-success">
          <Check size={19} strokeWidth={2.6} aria-hidden /> {t("Sent to the team", "Envoyé à l'équipe")}
        </p>
      )}
      <Textarea
        rows={3}
        value={note}
        maxLength={2000}
        onChange={(e) => {
          setNote(e.target.value);
          setSent(false);
        }}
        placeholder={ask ? t("What to change", "Quoi changer") : t("What the client said", "Ce que le client a dit")}
        aria-labelledby="pass"
        className="mt-3.5 text-[17px]!"
      />
      {error && (
        <p role="alert" className="mt-2 text-[15px] text-danger">
          {error}
        </p>
      )}
      <button type="button" disabled={pending || !note.trim()} onClick={send} className="call-save mt-3 h-[50px]! w-full">
        {pending ? t("Sending…", "Envoi…") : ask ? t("Ask for the changes", "Demander les changements") : t("Send", "Envoyer")}
      </button>
      {ask && <p className="mt-3 text-center text-[14px] text-muted">{t("The client approves from their own account.", "Le client approuve dans son propre compte.")}</p>}
    </section>
  );
}
