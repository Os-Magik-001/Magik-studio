"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/components/i18n";
import { askDesignTeam } from "@/app/actions/setup";

// Under a logo drawn from the client's idea: the designers can still make them another.
export function DesignTeamButton({ asked }: { asked: boolean }) {
  const t = useT();
  const [sent, setSent] = useState(asked);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (sent) return <p className="text-[15px] text-ink-2">{t("A designer is working on your logo.", "Un designer travaille sur votre logo.")}</p>;
  return (
    <div>
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await askDesignTeam();
            if (res.error) setError(res.error);
            else setSent(true);
          })
        }
      >
        {pending ? t("Sending…", "Envoi…") : t("Contact the design team", "Contacter l'équipe design")}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-[14px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
