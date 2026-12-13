import type { Metadata } from "next";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { inviteByToken } from "@/lib/invites";
import { formatMoney } from "@/lib/onboarding";
import { LinkButton } from "@/components/ui";
import { SetupFrame } from "@/components/setup/setup-frame";
import { JoinFlow } from "./join-flow";
import { getBrand } from "@/lib/brand-server";
import { getLang, getT } from "@/lib/i18n-server";
import { LANG_COOKIE, isLang, translator, type Lang } from "@/lib/i18n";
import { LangProvider } from "@/components/i18n";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const [t, { short }] = await Promise.all([getT(), getBrand()]);
  return { title: t(`Welcome to ${short}`, `Bienvenue chez ${short}`), robots: { index: false, follow: false } };
}

// The link a seller sends a new client. Public: it opens before the client has an account.
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await inviteByToken(token);
  // Until the person picks a language, the page speaks the one the seller set for the client.
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(chosen) ? chosen : invite ? (invite.client.language === "en" ? "en" : "fr") : await getLang();
  const t = translator(lang);

  if (!invite || invite.state !== "active") {
    const used = invite?.state === "used";
    const { short } = await getBrand();
    return (
      <LangProvider lang={lang}>
        <SetupFrame>
          <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
            <h1 className="font-display text-[30px] font-bold tracking-tight text-ink">
              {used ? t("Your account is already open", "Votre compte est déjà ouvert") : invite ? t("This link has expired", "Ce lien a expiré") : t("This link doesn't work", "Ce lien ne fonctionne pas")}
            </h1>
            <p className="mt-3 max-w-md text-[14.5px] text-ink-2">
              {used
                ? t("This link was used to open your account. Sign in to pick up where you left off.", "Ce lien a servi à ouvrir votre compte. Connectez-vous pour reprendre là où vous en étiez.")
                : t(
                    `For your security, links stop working after a while. Ask your contact at ${short} for a new one: it takes them a second.`,
                    `Par sécurité, les liens expirent après un certain temps. Demandez-en un nouveau à votre contact chez ${short} : c'est l'affaire d'une seconde.`,
                  )}
            </p>
            <LinkButton href={used ? "/login?next=/setup" : "/login"} variant={used ? "primary" : "secondary"} className="mt-7">
              {t("Sign in", "Se connecter")}
            </LinkButton>
          </div>
        </SetupFrame>
      </LangProvider>
    );
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const pack = invite.client.packs;
  return (
    <LangProvider lang={lang}>
      <SetupFrame>
        <JoinFlow
          token={token}
          clientName={invite.client.name}
          contactName={invite.client.contact_name ?? ""}
          email={invite.client.email ?? invite.email ?? ""}
          pack={pack ? `${pack.name} · ${formatMoney(pack.price_cents, "CAD", t.lang)}${pack.billing === "monthly" ? t(" a month", " par mois") : ""}` : null}
          signedInAs={typeof claims?.claims?.email === "string" ? claims.claims.email : null}
        />
      </SetupFrame>
    </LangProvider>
  );
}
