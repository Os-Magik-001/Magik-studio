import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, sellers } from "@/lib/crm/data";
import { ContactForm } from "../form";

export const metadata: Metadata = { title: "New contact" };

export default async function NewContactPage() {
  const { viewer, db } = await crmViewer();
  return (
    <WindowPage>
      <PageHeader eyebrow={<Link href="/crm/contacts">CRM · Contacts</Link>} title="New contact" description="A name, and a phone number or an email. The rest can wait." />
      <Card className="max-w-[820px] p-6">
        <ContactForm sellers={await sellers(db)} me={viewer.id} />
      </Card>
    </WindowPage>
  );
}
