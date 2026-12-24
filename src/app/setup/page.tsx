import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer, displayName } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { signedUrls } from "@/lib/storage";
import { QUESTIONS, readAnswers } from "@/lib/questionnaire";
import { REQUIRED_SETUP_QUESTIONS, SETUP_QUESTION_KEYS } from "@/lib/onboarding";
import { claudeConfigured } from "@/lib/claude";
import { readLogo } from "@/lib/logo";
import { CardStep } from "@/components/pay/my-card";
import { clientPay } from "@/lib/pay/cards";
import { SetupFrame } from "@/components/setup/setup-frame";
import { Button } from "@/components/ui";
import { BrandStep, ContractStep, DoneStep, QuestionsStep, ReferencesStep } from "./steps";
import { ShortName } from "@/components/brand";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Set up your space", "Configurez votre espace") };
}

type Step = "contract" | "card" | "questions" | "references" | "brand" | "done";

// The client's setup assistant, after they opened their account from the seller's link. It
// resumes at the first step not done; earlier steps can be reopened with ?step=.
export default async function SetupPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const t = await getT();
  const viewer = await getViewer();
  if (viewer.role !== "client") redirect("/");
  if (!viewer.clientId) return <BeingPrepared name={displayName(viewer)} t={t} />;
  const clientId = viewer.clientId;
  const supabase = await createClient();
  const admin = await agencyDb();
  const [{ step: asked }, { data: progress }, { data: client }, { data: contracts }, { data: form }, { data: library }, { data: refs }, { data: kit }] = await Promise.all([
    searchParams,
    supabase.from("onboardings").select("*").eq("client_id", clientId).maybeSingle(),
    supabase.from("clients").select("name, language, packs(name)").eq("id", clientId).maybeSingle(),
    supabase.from("contracts").select("id, file_name, storage_path, status").eq("client_id", clientId).order("created_at", { ascending: false }).limit(1),
    supabase.from("brand_questionnaires").select("answers").eq("client_id", clientId).maybeSingle(),
    supabase.from("reference_library").select("id, url, platform, title, note, tags, cover_path").eq("active", true).order("sort").order("created_at", { ascending: false }),
    // Clients don't read reference_videos through RLS; these are their own, by client id.
    admin.from("reference_videos").select("id, url, platform, title, note, library_id").eq("client_id", clientId).is("video_id", null).order("created_at"),
    supabase.from("brand_kits").select("logo_path").eq("client_id", clientId).maybeSingle(),
  ]);
  // No onboarding yet: the studio hasn't opened this client's setup. The app waits for it.
  if (!progress || !client) return <BeingPrepared name={displayName(viewer)} t={t} />;
  // Finished (the brand step finishes it, so production starts): the desktop, except right
  // after the last step, which shows that they're all set.
  if (progress.completed_at && asked !== "done") redirect("/");

  const contract = contracts?.[0] ?? null;
  // Their card, when the studio takes cards. Already given or passed over, it isn't a step any more
  // than the contract is: it shows as done.
  const pay = await clientPay(viewer.agencyId, clientId);
  const passed = !!progress.card_skipped_at && !pay?.card;
  const steps: { key: Step; label: string; done: boolean }[] = [
    ...(contract ? [{ key: "contract" as const, label: t("Contract", "Contrat"), done: contract.status === "signed" }] : []),
    ...(pay && !passed ? [{ key: "card" as const, label: t("Card", "Carte"), done: !!pay.card }] : []),
    { key: "questions", label: t("Questions", "Questions"), done: !!progress.questions_done_at },
    { key: "references", label: t("References", "Références"), done: !!progress.references_done_at },
    { key: "brand", label: t("Brand", "Marque"), done: !!progress.brand_done_at },
  ];
  const first = steps.find((s) => !s.done)?.key ?? "done";
  // Reopen a step already done, never skip ahead.
  const order = steps.map((s) => s.key);
  const step: Step =
    asked && order.includes(asked as Step) && (first === "done" || order.indexOf(asked as Step) <= order.indexOf(first)) && asked !== "contract" && asked !== "card"
      ? (asked as Step)
      : first;

  const covers = await signedUrls(
    "references",
    (library ?? []).map((l) => l.cover_path).filter((p): p is string => !!p),
  );
  const logo = kit?.logo_path ? (await signedUrls("brand", [kit.logo_path])).get(kit.logo_path) ?? null : null;
  const contractUrl =
    step === "contract" && contract ? (await admin.storage.from("contracts").createSignedUrl(contract.storage_path, 60 * 60)).data?.signedUrl ?? null : null;
  const answers = readAnswers(form?.answers);
  const questions = SETUP_QUESTION_KEYS.map((key) => QUESTIONS.find((q) => q.key === key)!).map((q) => ({ key: q.key, label: t(q.label), hint: t(q.hint), rows: q.rows }));

  return (
    <SetupFrame steps={step === "done" ? undefined : steps} current={step} wide={step === "brand" || step === "references"}>
      {step === "contract" && contract && <ContractStep contract={{ id: contract.id, fileName: contract.file_name, url: contractUrl }} name={displayName(viewer)} />}
      {step === "card" && pay && <CardStep name={client.name} required={pay.link.cardRequired} />}
      {step === "questions" && <QuestionsStep questions={questions} initial={answers} required={REQUIRED_SETUP_QUESTIONS} />}
      {step === "references" && (
        <ReferencesStep
          library={(library ?? []).map((l) => ({ id: l.id, url: l.url, platform: l.platform, title: l.title, note: l.note, tags: l.tags, cover: l.cover_path ? covers.get(l.cover_path) ?? null : null }))}
          added={(refs ?? []).map((r) => ({ id: r.id, url: r.url, platform: r.platform, title: r.title, note: r.note, libraryId: r.library_id }))}
        />
      )}
      {step === "brand" && <BrandStep logo={await readLogo(clientId, client.name)} canDraw={claudeConfigured()} />}
      {step === "done" && <DoneStep name={displayName(viewer)} clientName={client.name} logo={logo} asked={!logo && (await readLogo(clientId, client.name)).asked} />}
    </SetupFrame>
  );
}

// A client account the studio hasn't onboarded yet: nothing to use until it's set up.
function BeingPrepared({ name, t }: { name: string; t: T }) {
  return (
    <SetupFrame>
      <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <span className="app-icon h-20 w-20" style={{ background: "linear-gradient(180deg,var(--accent-light),var(--accent-deep))" }}>
          <span className="text-[34px]" aria-hidden>
            ✦
          </span>
        </span>
        <h1 className="mt-8 font-display text-[32px] leading-tight font-bold tracking-tight text-ink">
          {t(`Your space is being prepared, ${name.split(/\s+/)[0]}.`, `Votre espace est en préparation, ${name.split(/\s+/)[0]}.`)}
        </h1>
        <p className="mt-3 max-w-lg text-[15px] text-ink-2">
          {t.lang === "fr" ? (
            <>
              Votre contact chez <ShortName /> termine votre accueil. Dès que c&apos;est prêt, vous trouverez ici vos vidéos, votre marque et vos documents.
            </>
          ) : (
            <>
              Your <ShortName /> contact is finishing your onboarding. As soon as it&apos;s ready, you&apos;ll find your videos, your brand and your documents here.
            </>
          )}
        </p>
        <form action="/auth/signout" method="post" className="mt-9">
          <Button variant="secondary">{t("Sign out", "Se déconnecter")}</Button>
        </form>
      </div>
    </SetupFrame>
  );
}
