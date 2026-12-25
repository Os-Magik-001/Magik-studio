import { clientTitle } from "@/lib/titles";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { answeredCount, QUESTIONS, readAnswers } from "@/lib/questionnaire";
import { asCharte, asFindings, asPillars, asReels, asTrendAudio } from "@/lib/agent-types";
import { Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { clientFaces } from "@/lib/client-pictures";
import { LocalDate } from "@/components/local-date";
import { AutoRefresh } from "@/components/auto-refresh";
import { QuestionnaireForm, ResearchForm, StrategistButton } from "@/components/agents/forms";
import { FindingsView, StrategyView } from "@/components/agents/views";
import { WindowPage } from "@/components/desktop/window-page";
import { friendlyError } from "@/lib/errors";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";
import { progressText } from "@/lib/progress";

export async function generateMetadata({ params }: { params: Promise<{ clientId: string }> }): Promise<Metadata> {
  const t = await getT();
  return clientTitle((await params).clientId, t("Brand & strategy", "Marque et stratégie"), t(" · Brand & strategy", " · Marque et stratégie"));
}

const STATUS = {
  queued: { label: l("Queued", "En file"), tone: "neutral" },
  running: { label: l("Running", "En cours"), tone: "accent" },
  done: { label: l("Done", "Terminée"), tone: "success" },
  failed: { label: l("Failed", "Échec"), tone: "danger" },
} as const;

export default async function BrandPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  await requireRole("admin", "editor");
  const t = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) notFound();

  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, name").eq("id", clientId).maybeSingle();
  if (!client) notFound();

  const [{ data: form }, { data: strategy }, { data: reports }] = await Promise.all([
    supabase.from("brand_questionnaires").select("answers, updated_at").eq("client_id", clientId).maybeSingle(),
    supabase.from("brand_strategies").select("*").eq("client_id", clientId).maybeSingle(),
    supabase
      .from("trend_reports")
      .select("id, status, hashtags, accounts, progress, error, created_at, finished_at, findings, reels, audio")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  const answers = readAnswers(form?.answers);
  const answered = answeredCount(answers);
  const open = (reports ?? []).find((r) => r.status === "queued" || r.status === "running");
  const latest = (reports ?? []).find((r) => r.status === "done");
  const findings = asFindings(latest?.findings);

  return (
    <WindowPage>
      <PageHeader
        eyebrow={
          <>
            <Link href="/clients">Clients</Link> / <Link href={`/clients/${client.id}`}>{client.name}</Link>
          </>
        }
        lead={<PageFace src={(await clientFaces()).get(client.id) ?? null} name={client.name} size={56} />}
        title={t("Brand & strategy", "Marque et stratégie")}
        description={t("The answers become the brand: colors, fonts, voice and the videos to make.", "Les réponses deviennent la marque : couleurs, polices, ton et les vidéos à faire.")}
        actions={<LinkButton href={`/agents?client=${client.id}`}>{t("Open the agents", "Ouvrir les agents")}</LinkButton>}
      />
      {open && <AutoRefresh seconds={8} />}

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader
            title={t("1 · Questionnaire", "1 · Questionnaire")}
            description={
              form ? (
                <>
                  {t(`${answered} of ${QUESTIONS.length} answered`, `${answered} sur ${QUESTIONS.length} répondues`)} · {t("updated", "mis à jour")} <LocalDate value={form.updated_at} preset="short" />
                </>
              ) : (
                t("The client fills it in from their account, or you fill it in here.", "Le client le remplit depuis son compte, ou vous le remplissez ici.")
              )
            }
          />
          <div className="p-5">
            <QuestionnaireForm clientId={client.id} answers={answers} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title={t("2 · Brand strategy", "2 · Stratégie de marque")}
            description={t("The strategist designs the colors and fonts every video uses.", "Le stratège conçoit les couleurs et les polices de chaque vidéo.")}
            actions={strategy && <Badge tone="success">{t("Updated", "Mise à jour")} <LocalDate value={strategy.updated_at} preset="short" /></Badge>}
          />
          <div className="flex flex-col gap-5 p-5">
            {answered >= 4 ? (
              <StrategistButton clientId={client.id} again={!!strategy} />
            ) : (
              <p className="text-sm text-muted">{t("Answer at least 4 questions to run the strategist.", "Répondez à au moins 4 questions pour lancer le stratège.")}</p>
            )}
            {strategy ? (
              <StrategyView
                niche={strategy.niche}
                keywords={strategy.keywords}
                accounts={strategy.reference_accounts}
                business={strategy.business}
                audience={strategy.audience}
                needs={strategy.needs}
                pillars={asPillars(strategy.pillars)}
                charte={asCharte(strategy.charte)}
                clientId={client.id}
                clientName={client.name}
              />
            ) : (
              <EmptyState title={t("No strategy yet", "Pas encore de stratégie")}>{t("Run the strategist once the questionnaire is filled in.", "Lancez le stratège une fois le questionnaire rempli.")}</EmptyState>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title={t("3 · Viral research", "3 · Recherche virale")}
            description={t("The top reels of the niche, watched and explained.", "Les meilleures vidéos du créneau, regardées et expliquées.")}
          />
          <div className="flex flex-col gap-5 p-5">
            <ResearchForm
              clientId={client.id}
              hashtags={(strategy?.keywords ?? []).slice(0, 4).join(" ")}
              accounts={(strategy?.reference_accounts ?? []).slice(0, 4).join(" ")}
              disabled={open ? t("A research run is in progress.", "Une recherche est en cours.") : undefined}
            />
            {(reports ?? []).length > 0 && (
              <ul className="flex flex-col gap-2">
                {(reports ?? []).map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line px-3 py-2 text-[13px]">
                    <Badge tone={STATUS[r.status].tone}>{t(STATUS[r.status].label)}</Badge>
                    <span className="text-ink-2">
                      {[...r.hashtags.map((h) => `#${h}`), ...r.accounts.map((a) => `@${a}`)].join(" ")}
                    </span>
                    {r.progress && <span className="text-muted">· {progressText(r.progress, t.lang)}</span>}
                    {r.error && <span className="text-danger">· {friendlyError(r.error, t.lang)}</span>}
                    <span className="ml-auto text-xs text-muted">
                      <LocalDate value={r.created_at} preset="short" />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {findings && latest && <FindingsView findings={findings} reels={asReels(latest.reels)} audio={asTrendAudio(latest.audio)} />}
          </div>
        </Card>
      </div>
    </WindowPage>
  );
}
