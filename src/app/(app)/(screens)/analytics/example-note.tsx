import { FlaskConical } from "lucide-react";
import { getT } from "@/lib/i18n-server";
import { LinkButton } from "@/components/ui";

// Over every screen of the example, with the way out of it.
export async function ExampleNote({ leave }: { leave: string }) {
  const t = await getT();
  return (
    <div role="status" className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[18px] bg-info-soft px-4 py-3 text-ink">
      <FlaskConical size={18} aria-hidden className="shrink-0 text-info" />
      <p className="min-w-0 flex-1 basis-[200px] text-[14px]">
        <strong className="font-semibold">{t("Example", "Exemple")}</strong> · {t("these numbers aren't real.", "ces chiffres ne sont pas réels.")}
      </p>
      <LinkButton href={leave} size="sm" variant="secondary">
        {t("Leave the example", "Quitter l'exemple")}
      </LinkButton>
    </div>
  );
}
