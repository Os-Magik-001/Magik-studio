import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LangProvider } from "@/components/i18n";
import { SetupFrame } from "@/components/setup/setup-frame";
import { LinkButton } from "@/components/ui";
import { getAgency } from "@/lib/brand-server";
import { LANG_COOKIE, isLang, translator, type Lang } from "@/lib/i18n";
import { getLang, getT } from "@/lib/i18n-server";
import { hashToken } from "@/lib/invites";
import { createPlatformClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { OpenFranchise } from "./open";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Welcome to Magik", "Bienvenue chez Magik"), robots: { index: false, follow: false } };
}

// The clock, read once per request.
const nowMs = () => Date.now();

// The link the first studio sends to whoever runs a franchise. It opens at the franchise's own
// address, before anyone there has an account.
export default async function JoinFranchisePage({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, agency, jar] = await Promise.all([params, getAgency(), cookies()]);
  const { data: link } = /^[A-Za-z0-9_-]{20,64}$/.test(token)
    ? await createPlatformClient().from("franchises").select("contact_name, email, language, link_expires_at, link_used_at").eq("agency_id", agency.id).eq("link_hash", hashToken(token)).maybeSingle()
    : { data: null };
  const chosen = jar.get(LANG_COOKIE)?.value;
  const lang: Lang = isLang(chosen) ? chosen : link ? (link.language === "en" ? "en" : "fr") : await getLang();
  const t = translator(lang);

  if (!link || link.link_used_at || Date.parse(link.link_expires_at!) <= nowMs()) {
    const used = !!link?.link_used_at;
    return (
      <LangProvider lang={lang}>
        <SetupFrame>
          <div className="flex flex-1 flex-col items-center justify-center py-14 text-center">
            <h1 className="font-display text-[34px] font-bold tracking-tight text-ink">{used ? t("Your account is already open", "Votre compte est déjà ouvert") : link ? t("This link has expired", "Ce lien a expiré") : t("This link doesn't work", "Ce lien ne fonctionne pas")}</h1>
            <p className="mt-3 max-w-md text-[17px] text-ink-2">{used ? t("Sign in to go on.", "Connectez-vous pour continuer.") : t("Ask Magik for a new one.", "Demandez-en un nouveau à Magik.")}</p>
            <LinkButton href={used ? "/login?next=/franchise" : "/login"} variant={used ? "primary" : "secondary"} className="mt-8 h-12 px-7 text-[16px]">
              {t("Sign in", "Se connecter")}
            </LinkButton>
          </div>
        </SetupFrame>
      </LangProvider>
    );
  }

  const { data: claims } = await (await createClient()).auth.getClaims();
  return (
    <LangProvider lang={lang}>
      <SetupFrame>
        <OpenFranchise token={token} name={agency.name} contact={link.contact_name ?? ""} email={link.email ?? ""} signedInAs={typeof claims?.claims?.email === "string" ? claims.claims.email : null} />
      </SetupFrame>
    </LangProvider>
  );
}
