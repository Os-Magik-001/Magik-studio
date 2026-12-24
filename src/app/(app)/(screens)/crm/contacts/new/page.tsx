import type { Metadata } from "next";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, sellers } from "@/lib/crm/data";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";
import { CrmShell } from "../../shell";
import { ContactForm } from "../form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("New contact", "Nouveau contact") };
}

export default async function NewContactPage() {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  return (
    <WindowPage>
      <CrmShell active="contacts" title={t("New contact", "Nouveau contact")} back={{ href: "/crm/contacts", label: l("Contacts", "Contacts") }} action={<span />}>
        <section className="lg mx-auto w-full max-w-[820px] rounded-[30px] p-6">
          <ContactForm sellers={await sellers(db)} me={viewer.id} />
        </section>
      </CrmShell>
    </WindowPage>
  );
}
