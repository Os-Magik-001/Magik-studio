import type { Metadata } from "next";
import { PauseCircle } from "lucide-react";
import { SetupFrame } from "@/components/setup/setup-frame";
import { Button } from "@/components/ui";
import { getAgency } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Account paused", "Compte en pause") };
}

// Where a paused account lands: nothing to use until a studio manager resumes it. Everyone of a
// studio whose own access is on hold lands here too.
export default async function PausedPage() {
  const [t, { paused }] = await Promise.all([getT(), getAgency()]);
  return (
    <SetupFrame>
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <span className="app-icon h-20 w-20" style={{ background: "linear-gradient(180deg,#a1a1aa,#52525b)" }}>
          <PauseCircle size={40} strokeWidth={2} aria-hidden />
        </span>
        <h1 className="mt-8 font-display text-[32px] leading-tight font-bold tracking-tight text-ink">{paused ? t("This space is paused.", "Cet espace est en pause.") : t("This account is paused.", "Ce compte est en pause.")}</h1>
        <p className="mt-3 max-w-lg text-[15px] text-ink-2">
          {paused
            ? t("Everything in it is safe. Write to your studio to know more.", "Tout y est gardé. Écrivez à votre studio pour en savoir plus.")
            : t("Your studio manager has paused it for now. Ask them to resume it, then sign in again.", "Le gestionnaire du studio l'a mis en pause pour l'instant. Demandez-lui de le réactiver, puis reconnectez-vous.")}
        </p>
        <form action="/auth/signout" method="post" className="mt-9">
          <Button variant="secondary">{t("Sign out", "Se déconnecter")}</Button>
        </form>
      </div>
    </SetupFrame>
  );
}
