import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { signedUrls } from "@/lib/storage";
import { readAnswers } from "@/lib/questionnaire";
import { PLATFORM_LABEL, type ReferencePlatform } from "@/lib/reference-links";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { QuestionnaireForm } from "@/components/agents/forms";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";
import { asCharte, asPillars } from "@/lib/agent-types";
import { parseBrandType } from "@/lib/typography";
import { FontChooser } from "@/components/agents/brand-identity";
import { LogoMaker } from "@/components/logo/logo-maker";
import { DesignTeamButton } from "@/components/logo/logo-request";
import { claudeConfigured } from "@/lib/claude";
import { readLogo } from "@/lib/logo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Your brand", "Votre marque") };
}

// The client's brand: their logo and colors, the videos they love, and the questionnaire.
export default async function YourBrand() {
  const t = await getT();
  const viewer = await requireRole("client");
  if (!viewer.clientId) {
    return (
      <WindowPage>
        <PageHeader title={t("Your brand", "Votre marque")} />
        <EmptyState title={t("Your account isn't linked to a brand yet", "Votre compte n'est pas encore lié à une marque")}>{t("Ask the studio to link it.", "Demandez au studio de le lier.")}</EmptyState>
      </WindowPage>
    );
  }
  const supabase = await createClient();
  const admin = await agencyDb();
  const [{ data: form }, { data: kit }, { data: refs }, { data: client }, { data: strategy }] = await Promise.all([
    supabase.from("brand_questionnaires").select("answers").eq("client_id", viewer.clientId).maybeSingle(),
    supabase.from("brand_kits").select("logo_path, logo_source, colors, fonts").eq("client_id", viewer.clientId).maybeSingle(),
    // Clients don't read reference_videos through RLS; these are their own, by client id.
    admin.from("reference_videos").select("id, url, platform, title, note").eq("client_id", viewer.clientId).is("video_id", null).order("created_at"),
    supabase.from("clients").select("name").eq("id", viewer.clientId).maybeSingle(),
    // The fonts the studio's strategist designed for them (clients don't read strategies directly).
    admin.from("brand_strategies").select("niche, pillars, charte").eq("client_id", viewer.clientId).maybeSingle(),
  ]);
  const type = parseBrandType(asCharte(strategy?.charte)?.type);
  const logo = kit?.logo_path ? (await signedUrls("brand", [kit.logo_path])).get(kit.logo_path) : null;
  const drawn = await readLogo(viewer.clientId, client?.name ?? "");

  return (
    <WindowPage>
      <PageHeader
        title={t("Your brand", "Votre marque")}
        description={t("Your logo, colors, favorite videos and business details. We use them on every video.", "Votre logo, vos couleurs, vos vidéos préférées et votre entreprise. Nous nous en servons pour chaque vidéo.")}
      />
      {!logo && (
        <section className="lg mb-5 flex min-h-[420px] flex-col rounded-[30px] p-6 @min-[48rem]:p-9">
          <LogoMaker start={drawn} ready={claudeConfigured()} />
        </section>
      )}
      <div className="grid gap-5 @min-[64rem]:grid-cols-2">
        <Card>
          <CardHeader title={logo ? t("Logo and colors", "Logo et couleurs") : t("Colors", "Couleurs")} />
          <div className="flex flex-wrap items-center gap-6 p-5">
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt={t("Your logo", "Votre logo")} className="h-28 w-56 rounded-[16px] bg-white object-contain p-4" />
            )}
            <div className="flex flex-col gap-3">
              {logo && (kit?.logo_source === "created" || drawn.asked) && <DesignTeamButton asked={drawn.asked} />}
              {!logo && !kit?.colors?.length && <p className="text-[15px] text-muted">{t("None yet.", "Aucune pour l'instant.")}</p>}
              {!!kit?.colors?.length && (
                <div className="flex gap-1.5">
                  {kit.colors.map((c) => (
                    <span key={c} title={c} className="h-7 w-7 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]" style={{ background: c }} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
        {type && (
          <Card className="@min-[64rem]:col-span-2">
            <CardHeader title={t("Your fonts", "Vos polices")} description={t("How the text of your videos looks. Approve them, or ask for something else.", "L'allure du texte de vos vidéos. Approuvez-les, ou demandez autre chose.")} />
            <div className="p-5">
              <FontChooser
                clientId={viewer.clientId}
                type={type}
                forClient
                sample={{
                  title: client?.name ?? t("Your brand", "Votre marque"),
                  accent: asPillars(strategy?.pillars)[0]?.name ?? t("made with care", "fait avec soin"),
                  body: strategy?.niche ?? t("Every caption of every video reads like this.", "Chaque sous-titre de chaque vidéo se lit ainsi."),
                }}
              />
            </div>
          </Card>
        )}
        <Card>
          <CardHeader title={t("Videos you love", "Vos vidéos préférées")} description={t("The references the studio works from.", "Les références dont le studio s'inspire.")} />
          {refs?.length ? (
            <ul className="divide-y divide-white/[0.07]">
              {refs.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
                  <Badge>{t(PLATFORM_LABEL[r.platform as ReferencePlatform] ?? PLATFORM_LABEL.other)}</Badge>
                  <a href={r.url} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-1.5 text-[13.5px] text-ink hover:text-accent">
                    <span className="truncate">{r.title ?? r.url}</span> <ExternalLink size={12} className="shrink-0" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-[13.5px] text-muted">{t("None yet.", "Aucune pour l'instant.")}</p>
          )}
        </Card>
      </div>
      <Card className="mt-5">
        <CardHeader title={t("Questionnaire", "Questionnaire")} description={t("Answer what you can. You can change it any time.", "Répondez à ce que vous pouvez. Vous pouvez modifier vos réponses en tout temps.")} />
        <div className="p-5">
          <QuestionnaireForm answers={readAnswers(form?.answers)} submitLabel={form ? t("Update my answers", "Mettre à jour mes réponses") : t("Send my answers", "Envoyer mes réponses")} />
        </div>
      </Card>
    </WindowPage>
  );
}
