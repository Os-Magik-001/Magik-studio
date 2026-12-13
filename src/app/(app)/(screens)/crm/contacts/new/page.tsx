import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, sellers } from "@/lib/crm/data";
import { getT } from "@/lib/i18n-server";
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
      <PageHeader eyebrow={<Link href="/crm/contacts">CRM · Contacts</Link>} title={t("New contact", "Nouveau contact")} description={t("A name, and a phone number or an email. The rest can wait.", "Un nom, et un numéro ou un courriel. Le reste peut attendre.")} />
      <Card className="max-w-[820px] p-6">
        <ContactForm sellers={await sellers(db)} me={viewer.id} />
      </Card>
    </WindowPage>
  );
}
