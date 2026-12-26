import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageFace } from "@/components/analytics/page-face";
import { WindowPage } from "@/components/desktop/window-page";
import { AutoForm } from "@/components/trials/forms";
import { l } from "@/lib/i18n";
import { getT } from "@/lib/i18n-server";
import { createClient } from "@/lib/supabase/server";
import { trialAccounts, trialsViewer } from "@/lib/trials/data";
import { candidates } from "@/lib/trials/run";
import { FranchiseShell as BigShell } from "../../franchises/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Automatic mode", "Mode automatique") };
}

// The automatic mode of one account: which days, around what time, and what comes after.
export default async function AutoTrialsPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const viewer = await trialsViewer();
  const [t, q, accounts] = await Promise.all([getT(), searchParams, trialAccounts(viewer)]);
  const account = accounts.find((a) => a.id === q.account);
  if (viewer.role !== "admin" || !account?.clientId) redirect("/trials");
  if (account.state !== "ready") redirect(`/trials/connect?for=${account.clientId}`);
  const waiting = (await candidates(await createClient(), { id: account.id, client_id: account.clientId })).length;

  return (
    <WindowPage>
      <BigShell title={account.name} lead={<PageFace src={account.picture} name={account.name} size={46} />} back={{ href: `/trials?account=${account.id}`, label: l("Trial reels", "Reels d'essai") }}>
        <div className="crm-body">
          <section className="lg mx-auto w-full max-w-[860px] rounded-[34px] p-6 @min-[60rem]:p-10">
            <h2 className="prod-title is-wide text-ink">{t("Automatic mode", "Mode automatique")}</h2>
            <p className="mt-3 mb-7 text-[18px] text-muted">
              {waiting
                ? t(`The approved videos go out in turn. ${waiting} waiting.`, `Les vidéos approuvées partent une à une. ${waiting} en attente.`)
                : t("The approved videos go out in turn. None is waiting for now.", "Les vidéos approuvées partent une à une. Aucune n'attend pour l'instant.")}
            </p>
            <AutoForm key={account.id} accountId={account.id} first={!account.plan} plan={account.plan ?? { active: true, days: [1, 3, 5], time: "18:00", graduation: "auto" }} />
          </section>
        </div>
      </BigShell>
    </WindowPage>
  );
}
