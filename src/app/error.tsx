"use client";

import { SetupFrame } from "@/components/setup/setup-frame";
import { Button } from "@/components/ui";
import { useT } from "@/components/i18n";

// The whole screen failed on the server (the database didn't answer): said plainly, with a button
// that asks again. A single window that fails has its own ((app)/(screens)/error.tsx).
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  return (
    <SetupFrame>
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <h1 className="font-display text-[30px] font-bold tracking-tight text-ink">{t("This didn't load.", "Le chargement n'a pas abouti.")}</h1>
        <p className="mt-3 max-w-md text-[14.5px] text-ink-2">{t("Your work is safe. Try again in a moment.", "Votre travail est gardé. Réessayez dans un instant.")}</p>
        <Button className="mt-7" onClick={() => retry()}>
          {t("Try again", "Réessayer")}
        </Button>
      </div>
    </SetupFrame>
  );
}
