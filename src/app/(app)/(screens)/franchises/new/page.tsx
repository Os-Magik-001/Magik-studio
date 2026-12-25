import type { Metadata } from "next";
import { WindowPage } from "@/components/desktop/window-page";
import { plainAgencies, requireOwner } from "@/lib/franchise/data";
import { getT } from "@/lib/i18n-server";
import { NewFranchise } from "../forms";
import { ALL_FRANCHISES, FranchiseShell } from "../shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New franchise", "Nouvelle franchise") };
}

export default async function NewFranchisePage() {
  await requireOwner();
  const [t, studios] = await Promise.all([getT(), plainAgencies()]);
  return (
    <WindowPage>
      <FranchiseShell title={t("New franchise", "Nouvelle franchise")} back={ALL_FRANCHISES}>
        <div className="crm-body">
          <NewFranchise studios={studios} />
        </div>
      </FranchiseShell>
    </WindowPage>
  );
}
