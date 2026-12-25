"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Avatar, Badge, Button } from "@/components/ui";
import { takeClientBack } from "@/app/actions/franchise";
import { sayMoney } from "@/lib/franchise/share";
import type { FranchiseClient } from "@/lib/franchise/data";

// The franchise's clients: the ones the first studio gave it (which it can take back), and its own.
export function FranchiseClients({ rows, currency }: { rows: FranchiseClient[]; currency: string }) {
  const t = useT();
  const router = useRouter();
  const [asking, setAsking] = useState<string | null>(null);
  if (!rows.length) return <p className="lg rounded-[28px] px-6 py-10 text-center text-[16px] text-muted">{t("No clients yet.", "Aucun client pour l'instant.")}</p>;
  return (
    <ul className="lg crm-group">
      {rows.map((c) => (
        <li key={c.id} className="crm-line">
          <Avatar name={c.name} size={44} />
          <div className="crm-line-in flex-wrap gap-y-3">
            <div className="min-w-0 flex-1 basis-[200px]">
              <p className="truncate text-[18px] font-semibold text-ink">{c.name}</p>
              <p className="text-[15px] text-muted">{t(`${c.open} in progress · ${c.done} delivered`, `${c.open} en cours · ${c.done} ${c.done > 1 ? "livrées" : "livrée"}`)}</p>
            </div>
            {c.given ? <Badge tone="accent">{t("Given by you", "Confié par vous")}</Badge> : <Badge>{t("Its own", "Le sien")}</Badge>}
            <p className="min-w-[90px] text-right text-[18px] font-semibold text-ink tabular-nums">{sayMoney(c.paid, currency, t.lang)}</p>
            {c.given && asking !== c.id && (
              <Button type="button" size="sm" onClick={() => setAsking(c.id)}>
                {t("Take back", "Reprendre")}
              </Button>
            )}
            {asking === c.id && (
              <ActionForm
                action={takeClientBack}
                onSuccess={() => {
                  setAsking(null);
                  router.refresh();
                }}
                className="flex basis-full flex-wrap items-center gap-2.5 rounded-[20px] bg-white/[0.06] p-4 [&>p]:mt-0 [&>p]:basis-full [&>p]:text-[15px]"
              >
                <input type="hidden" name="clientId" value={c.id} />
                <span className="min-w-0 flex-1 basis-[240px] text-[16px] text-ink">{t("Their whole folder comes back to you. They sign in at your address again.", "Tout son dossier revient chez vous. Il se reconnecte à votre adresse.")}</span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(null)}>
                  {t("Cancel", "Annuler")}
                </Button>
                <SubmitButton size="sm" pendingText={t("Moving…", "Transfert…")}>
                  {t("Take back", "Reprendre")}
                </SubmitButton>
              </ActionForm>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
