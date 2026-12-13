import Link from "next/link";
import { SetupFrame } from "@/components/setup/setup-frame";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

// An address that isn't part of the app.
export default async function NotFound() {
  const [brand, t] = await Promise.all([getBrand(), getT()]);
  return (
    <SetupFrame>
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <h1 className="font-display text-[30px] font-bold tracking-tight text-ink">{t("This page doesn't exist.", "Cette page n'existe pas.")}</h1>
        <p className="mt-3 max-w-md text-[14.5px] text-ink-2">{t("The link may be old, or mistyped.", "Le lien est peut-être ancien ou mal écrit.")}</p>
        <Link href="/" className="glass-tint mt-7 inline-flex h-10 items-center rounded-full px-6 text-[14px] font-semibold">
          {t(`Back to ${brand.product}`, `Retour à ${brand.product}`)}
        </Link>
      </div>
    </SetupFrame>
  );
}
