import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { WindowPage } from "@/components/desktop/window-page";
import { getBrand } from "@/lib/brand-server";
import { crmViewer } from "@/lib/crm/data";
import { fullName } from "@/lib/crm/types";
import { zohoLink, zohoStages } from "@/lib/crm/zoho";
import { problemText } from "@/lib/crm/zoho-shape";
import { getT } from "@/lib/i18n-server";
import { siteOrigin } from "@/lib/invites";
import { CrmShell } from "../shell";
import { ZohoKeys, ZohoReady, ZohoSignIn } from "./guide";

export const metadata: Metadata = { title: "Zoho" };

// The studio's Zoho CRM, linked once by a studio manager: the client made at Zoho, the sign-in,
// then the Zoho stage of a quote and the contacts that didn't go.
export default async function ZohoPage({ searchParams }: { searchParams: Promise<{ change?: string; zoho?: string }> }) {
  const [{ viewer, db }, t, q, origin, brand] = await Promise.all([crmViewer(), getT(), searchParams, siteOrigin(), getBrand()]);
  if (viewer.role !== "admin") redirect("/crm");
  const link = await zohoLink(viewer.agencyId);
  const connected = !!link?.refreshToken;
  const [stages, { data: stuck }] = await Promise.all([
    connected ? zohoStages(viewer.agencyId, link).catch(() => [] as string[]) : Promise.resolve([] as string[]),
    db.from("leads").select("id, first_name, last_name, zoho_problem").not("zoho_problem", "is", null).order("updated_at", { ascending: false }).limit(20),
  ]);
  const said =
    q.zoho === "connected"
      ? t("Zoho is linked.", "Zoho est relié.")
      : q.zoho === "cancelled"
        ? t("The sign-in was cancelled at Zoho.", "La connexion a été annulée chez Zoho.")
        : q.zoho === "failed"
          ? t("The sign-in didn't go through. Check the region and the two values, then try again.", "La connexion n'a pas abouti. Vérifiez la région et les deux valeurs, puis réessayez.")
          : null;
  return (
    <WindowPage>
      <CrmShell active="zoho">
        {said && (
          <p role="status" className="lg mx-auto mb-4 w-full max-w-[860px] rounded-[22px] px-4 py-3 text-[16px] text-ink">
            {said}
          </p>
        )}
        {!link || q.change === "keys" ? (
          <ZohoKeys origin={origin} studio={brand.studio} region={link?.region ?? null} replacing={!!link} />
        ) : !connected ? (
          <ZohoSignIn />
        ) : (
          <ZohoReady
            account={link.accountName}
            stages={stages}
            stage={link.quoteStage}
            problems={(stuck ?? []).map((p) => ({ id: p.id, name: fullName(p), why: t(problemText(p.zoho_problem!)) }))}
          />
        )}
      </CrmShell>
    </WindowPage>
  );
}
