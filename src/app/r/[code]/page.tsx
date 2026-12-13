import type { Metadata } from "next";
import { agencyDb } from "@/lib/supabase/agency";
import { SetupFrame, Hello } from "@/components/setup/setup-frame";
import { ReferralForm } from "./referral-form";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const [t, { short }] = await Promise.all([getT(), getBrand()]);
  return { title: t(`You're invited to ${short}`, `Vous êtes invité chez ${short}`), robots: { index: false, follow: false } };
}

// Someone's referral link: the people they refer leave their details for the studio. Public.
export default async function ReferralPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [brand, t] = await Promise.all([getBrand(), getT()]);
  const valid = /^[0-9a-z]{4,16}$/i.test(code);
  const { data: referrer } = valid
    ? await (await agencyDb()).from("profiles").select("full_name, email, paused_at").eq("referral_code", code.toLowerCase()).maybeSingle()
    : { data: null };
  // First name only: the page is public.
  const first = referrer && !referrer.paused_at ? (referrer.full_name ?? referrer.email.split("@")[0]).split(/\s+/)[0] : null;
  return (
    <SetupFrame>
      <div className="flex flex-1 flex-col items-center py-4 text-center">
        <Hello word={t("welcome", "bienvenue")} />
        {first ? (
          <>
            <h1 className="mt-2 font-display text-[30px] leading-tight font-bold tracking-tight text-ink">
              {t(`${first} thinks ${brand.short} can help your business.`, `${first} pense que ${brand.short} peut aider votre entreprise.`)}
            </h1>
            <p className="mt-3 max-w-lg text-[15px] text-ink-2">
              {t(
                `${brand.studio} makes the videos that bring businesses their clients: strategy, scripts, shoots and editing. Leave your details and the studio will reach out.`,
                `${brand.studio} crée les vidéos qui amènent des clients aux entreprises : stratégie, scripts, tournages et montage. Laissez vos coordonnées et le studio vous contactera.`,
              )}
            </p>
            <div className="mt-8 w-full max-w-md text-left">
              <ReferralForm code={code.toLowerCase()} />
            </div>
          </>
        ) : (
          <>
            <h1 className="mt-2 font-display text-[30px] font-bold tracking-tight text-ink">{t("This invitation link doesn't work.", "Ce lien d'invitation ne fonctionne pas.")}</h1>
            <p className="mt-3 max-w-md text-[14.5px] text-ink-2">
              {t("Ask the person who sent it for a new one, or write to the studio directly.", "Demandez-en un nouveau à la personne qui vous l'a envoyé, ou écrivez directement au studio.")}
            </p>
          </>
        )}
      </div>
    </SetupFrame>
  );
}
