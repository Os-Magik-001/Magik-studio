import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, Check, ChevronDown, ChevronRight, CircleAlert } from "lucide-react";
import { PageFace } from "@/components/analytics/page-face";
import { WindowPage } from "@/components/desktop/window-page";
import { CopyButton } from "@/components/franchise/kit";
import { Click, Hint, Open, Step } from "@/components/setup-steps";
import { TurnOn } from "@/components/trials/forms";
import { ConnectToPost } from "@/components/trials/kit";
import { Badge, buttonClass, cx } from "@/components/ui";
import { appKeys } from "@/lib/analytics/apps";
import { resolveScope } from "@/lib/analytics/connect";
import { full } from "@/lib/analytics/format";
import { scopeParam } from "@/lib/analytics/types";
import { getAgency } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import { l, type L } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { createClient } from "@/lib/supabase/server";
import { trialAccounts, trialsViewer } from "@/lib/trials/data";
import { FranchiseShell as BigShell } from "../../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Instagram accounts", "Comptes Instagram") };
}

// What the sign-in at Facebook came back with.
const OUTCOME: Record<string, { good?: boolean; text: L }> = {
  done: { good: true, text: l("Connected. This account can post trial reels.", "Connecté. Ce compte peut publier des reels d'essai.") },
  pick: { good: true, text: l("Connected. Choose the account to use below.", "Connecté. Choisissez le compte à utiliser ci-dessous.") },
  missing: { text: l("Signed in, but posting wasn't allowed. Connect again and accept every permission.", "Connecté, mais la publication n'a pas été autorisée. Recommencez en acceptant toutes les autorisations.") },
  empty: { text: l("Signed in, but no professional Instagram account was found. It must be linked to a Facebook Page.", "Connecté, mais aucun compte Instagram professionnel trouvé. Il doit être lié à une Page Facebook.") },
  cancelled: { text: l("Sign-in cancelled. Nothing changed.", "Connexion annulée. Rien n'a changé.") },
  refused: { text: l("Access was refused. Connect again and accept every permission.", "L'accès a été refusé. Recommencez en acceptant toutes les autorisations.") },
  failed: { text: l("Facebook didn't accept the sign-in. If it said “Invalid Scopes”, follow the guide below.", "Facebook n'a pas accepté la connexion. S'il a affiché « Invalid Scopes », suivez le guide ci-dessous.") },
  "not-ready": { text: l("The studio's Meta keys are missing.", "Les clés Meta du studio manquent.") },
};

// Which Instagram accounts may post, and signing in to allow it.
export default async function TrialConnectPage({ searchParams }: { searchParams: Promise<{ for?: string; connect?: string }> }) {
  const viewer = await trialsViewer();
  if (viewer.role !== "admin") redirect("/trials");
  const [t, q] = await Promise.all([getT(), searchParams]);
  const back = { href: "/trials", label: l("Trial reels", "Reels d'essai") };
  const all = await trialAccounts(viewer, true);

  if (!q.for) {
    const [{ data: clients }, faces, agency] = await Promise.all([(await createClient()).from("clients").select("id, name").order("name").limit(500), clientFaces(), getAgency()]);
    const row = (scope: string, clientId: string | null, name: string, picture: string | null) => {
      const mine = all.filter((a) => a.clientId === clientId);
      const best = mine.find((a) => a.active && a.state === "ready") ?? mine.find((a) => a.active) ?? mine[0];
      return (
        <li key={scope}>
          <Link href={`/trials/connect?for=${scope}`} className="crm-line">
            <PageFace src={best?.picture ?? picture} name={name} size={50} />
            <span className="crm-line-in">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[19px] font-semibold text-ink">{name}</span>
                <span className="block truncate text-[16px] text-muted">{best ? best.handle : t("No Instagram account yet", "Pas encore de compte Instagram")}</span>
              </span>
              {best?.active && best.state === "ready" ? <Badge tone="success">{t("Can post", "Peut publier")}</Badge> : <Badge>{t("To connect", "À connecter")}</Badge>}
              <ChevronRight size={20} aria-hidden className="shrink-0 text-muted/60" />
            </span>
          </Link>
        </li>
      );
    };
    return (
      <WindowPage>
        <BigShell title={t("Whose Instagram?", "L'Instagram de qui ?")} back={back}>
          <div className="crm-body">
            <ul className="lg crm-group mx-auto w-full max-w-[860px]">
              {row("studio", null, agency.name, null)}
              {(clients ?? []).map((c) => row(c.id, c.id, c.name, faces.get(c.id) ?? null))}
            </ul>
          </div>
        </BigShell>
      </WindowPage>
    );
  }

  const scope = await resolveScope(viewer, q.for);
  if (!scope) notFound();
  const at = scopeParam(scope);
  const [keys, origin, agency] = await Promise.all([appKeys(viewer.agencyId), siteOrigin(), getAgency()]);
  const accounts = all.filter((a) => a.clientId === scope.clientId);
  const ready = accounts.filter((a) => a.active && a.state === "ready");
  const outcome = q.connect ? OUTCOME[q.connect] : undefined;
  const name = scope.name ?? agency.name;

  return (
    <WindowPage>
      <BigShell title={name} lead={<PageFace src={accounts[0]?.picture ?? null} name={name} size={46} />} back={{ href: "/trials/connect", label: l("Instagram accounts", "Comptes Instagram") }}>
        <div className="crm-body gap-6">
          <section className="lg mx-auto w-full max-w-[860px] rounded-[34px] p-6 @min-[60rem]:p-10">
            <h2 className="prod-title is-wide max-w-[20ch] text-ink">{ready.length ? t("It can post trial reels.", "Il peut publier des reels d'essai.") : t("Allow posting on Instagram", "Autorisez la publication sur Instagram")}</h2>
            {outcome && !(outcome.good && ready.length) && (
              <p role="status" className={cx("mt-5 flex items-start gap-3 rounded-[20px] p-4 text-[17px] text-ink", outcome.good ? "bg-success-soft" : "bg-warning-soft")}>
                {outcome.good ? <Check size={21} aria-hidden className="mt-0.5 shrink-0" /> : <CircleAlert size={21} aria-hidden className="mt-0.5 shrink-0" />} {t(outcome.text)}
              </p>
            )}
            {accounts.length > 0 && (
              <ul className="mt-7 grid gap-3">
                {accounts.map((a) => (
                  <li key={a.id} className="lg-row flex flex-wrap items-center gap-4 rounded-[24px] p-4">
                    <PageFace src={a.picture} name={a.handle} size={52} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[19px] font-semibold text-ink">{a.handle}</span>
                      <span className="block text-[16px] text-muted">
                        {a.followers === null ? "" : t(`${full(a.followers, "en")} followers`, `${full(a.followers, "fr")} abonnés`)}
                        {a.followers !== null && a.followers < 1000 ? t(" · Instagram may say no under 1,000", " · Instagram peut refuser sous 1 000") : ""}
                      </span>
                    </span>
                    {!a.active ? <TurnOn id={a.id} /> : a.state === "ready" ? <Badge tone="success">{t("Can post", "Peut publier")}</Badge> : <Badge tone="warning">{a.state === "ended" ? t("Signed out", "Déconnecté") : t("Numbers only", "Chiffres seulement")}</Badge>}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {!keys.meta ? (
                <Link href="/analytics/setup" className={cx(buttonClass("primary"), "prod-cta")}>
                  {t("Add the Meta keys", "Ajouter les clés Meta")} <ArrowRight size={19} aria-hidden />
                </Link>
              ) : ready.length ? (
                <>
                  <Link href={`/trials/new?account=${ready[0].id}`} className={cx(buttonClass("primary"), "prod-cta")}>
                    {t("Pick a video", "Choisir une vidéo")} <ArrowRight size={19} aria-hidden />
                  </Link>
                  <ConnectToPost scope={at} variant="secondary">
                    {t("Connect again", "Reconnecter")}
                  </ConnectToPost>
                </>
              ) : (
                <ConnectToPost scope={at} className="prod-cta">
                  {t("Sign in with Facebook", "Se connecter avec Facebook")}
                </ConnectToPost>
              )}
            </div>
            {!ready.length && keys.meta && <p className="mt-4 text-[16px] text-muted">{t("With the Facebook account that runs the Page. Accept every permission.", "Avec le compte Facebook qui gère la Page. Acceptez toutes les autorisations.")}</p>}
          </section>

          {!ready.length && keys.meta && scope.clientId && (
            <section className="lg mx-auto flex w-full max-w-[860px] flex-wrap items-center justify-between gap-4 rounded-[28px] p-6">
              <div className="min-w-0">
                <p className="text-[19px] font-semibold text-ink">{t("Your client signs in instead?", "C'est votre client qui se connecte ?")}</p>
                <p className="text-[16px] text-muted">{t("Send this link. It opens with the client's own access.", "Envoyez ce lien. Il s'ouvre avec l'accès du client.")}</p>
              </div>
              <CopyButton variant="secondary" text={`${origin}/api/connect/meta/start?k=publish`} label={t("Copy the link", "Copier le lien")} />
            </section>
          )}

          {!ready.length && keys.meta?.own && (
            <details className="lg group mx-auto w-full max-w-[860px] rounded-[28px] p-6" open={q.connect === "failed"}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[19px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                {t("The first time: open posting in your Meta app", "La première fois : ouvrez la publication dans votre app Meta")}
                <ChevronDown size={21} aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <ol className="mt-6 flex flex-col gap-6">
                <Step n={1} title={t("Open the Instagram use case", "Ouvrez le cas d'utilisation Instagram")}>
                  <Hint>
                    <Click fr="Cas d'utilisation">Use cases</Click> › <Click fr="Gérer la messagerie et le contenu sur Instagram">Manage messaging & content on Instagram</Click> › <Click fr="Personnaliser">Customize</Click>
                  </Hint>
                  <div>
                    <Open href={`https://developers.facebook.com/apps/${keys.meta.id}/`}>{t("Open your app", "Ouvrir votre app")}</Open>
                  </div>
                </Step>
                <Step n={2} title={t("Press “Add” on this permission", "Appuyez sur « Ajouter » pour cette autorisation")}>
                  <p>
                    <span className="rounded-[8px] bg-white/[0.07] px-2 py-0.5 font-mono text-[14px] text-ink">instagram_content_publish</span>
                  </p>
                </Step>
                {keys.meta.config && (
                  <Step n={3} title={t("Tick it in your login configuration too", "Cochez-la aussi dans votre configuration de connexion")}>
                    <Hint>
                      <Click>Facebook Login for Business</Click> › <Click>Configurations</Click>
                    </Hint>
                  </Step>
                )}
                <Step n={keys.meta.config ? 4 : 3} title={t("Come back here and sign in", "Revenez ici et connectez-vous")}>
                  <Hint>{t("Until Meta has reviewed your app, only people with a role on it can sign in.", "Tant que Meta n'a pas examiné votre app, seules les personnes qui y ont un rôle peuvent se connecter.")}</Hint>
                </Step>
              </ol>
            </details>
          )}
        </div>
      </BigShell>
    </WindowPage>
  );
}
