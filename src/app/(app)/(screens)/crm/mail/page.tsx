import type { Metadata } from "next";
import { WindowPage } from "@/components/desktop/window-page";
import { getBrand } from "@/lib/brand-server";
import { crmViewer, sellers } from "@/lib/crm/data";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { CrmShell } from "../shell";
import { MailKeys, MailTeam, MyMailbox } from "./guide";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Emails", "Courriels") };
}

// Emails with contacts: the studio's Microsoft 365 app (a manager sets it up once), then each
// person's own Outlook.
export default async function MailPage({ searchParams }: { searchParams: Promise<{ change?: string; mail?: string }> }) {
  const [{ viewer, db }, t, q, origin, brand] = await Promise.all([crmViewer(), getT(), searchParams, siteOrigin(), getBrand()]);
  const manager = viewer.role === "admin";
  const [{ data: app }, { data: boxes }, people] = await Promise.all([db.from("mail_apps").select("client_id").maybeSingle(), db.from("mail_boxes").select("user_id, address, problem"), sellers(db)]);
  const mine = (boxes ?? []).find((b) => b.user_id === viewer.id) ?? null;
  const said =
    q.mail === "connected"
      ? t("Your Outlook is linked. Your recent emails with contacts are being read.", "Votre Outlook est relié. Vos courriels récents avec les contacts sont en lecture.")
      : q.mail === "cancelled"
        ? t("The sign-in was cancelled.", "La connexion a été annulée.")
        : q.mail === "consent"
          ? t("Microsoft asks an administrator to approve the app first: “Grant admin consent” in step 3.", "Microsoft demande d'abord l'accord d'un administrateur : « Accorder un consentement d'administrateur » à l'étape 3.")
          : q.mail === "failed"
            ? t("The sign-in didn't go through. Try again.", "La connexion n'a pas abouti. Réessayez.")
            : null;
  return (
    <WindowPage>
      <CrmShell active="mail">
        {said && (
          <p role="status" className="lg mx-auto mb-4 w-full max-w-[860px] rounded-[22px] px-4 py-3 text-[16px] text-ink">
            {said}
          </p>
        )}
        {!app || (manager && q.change === "keys") ? (
          manager ? (
            <MailKeys origin={origin} studio={brand.studio} replacing={!!app} />
          ) : (
            <p className="lg mx-auto w-full max-w-[860px] rounded-[30px] p-6 text-[16px] text-ink-2">{t("A studio manager sets up emails once, here. Then you connect your Outlook.", "Un gestionnaire du studio configure les courriels une fois, ici. Ensuite, vous connectez votre Outlook.")}</p>
          )
        ) : (
          <div className="flex flex-col gap-5">
            <MyMailbox address={mine?.address ?? null} ended={!!mine?.problem} />
            {manager && <MailTeam people={people.map((p) => ({ id: p.id, name: p.name, address: (boxes ?? []).find((b) => b.user_id === p.id)?.address ?? null, ended: !!(boxes ?? []).find((b) => b.user_id === p.id)?.problem }))} />}
          </div>
        )}
      </CrmShell>
    </WindowPage>
  );
}
