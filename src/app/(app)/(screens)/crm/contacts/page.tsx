import type { Metadata } from "next";
import { WindowPage } from "@/components/desktop/window-page";
import { crmViewer, listContacts, sellers } from "@/lib/crm/data";
import { fullName } from "@/lib/crm/types";
import { getT } from "@/lib/i18n-server";
import { CrmShell } from "../shell";
import { ContactTable, type ContactLine } from "./table";

export const metadata: Metadata = { title: "Contacts" };

// Everyone the studio is talking to: the quiz's leads, the people who booked a call, and the
// contacts the sellers add themselves.
export default async function ContactsPage() {
  const { viewer, db } = await crmViewer();
  const [contacts, people, t] = await Promise.all([listContacts(db), sellers(db), getT()]);
  const lines: ContactLine[] = contacts.map((c) => ({
    id: c.id,
    name: fullName({ first_name: c.firstName, last_name: c.lastName }),
    business: c.business,
    email: c.email,
    phone: c.phone,
    stage: c.status,
    owner: people.find((p) => p.id === c.ownerId)?.name ?? null,
    mine: !c.ownerId || c.ownerId === viewer.id,
    followUpAt: c.followUpAt,
    lastContactAt: c.lastContactAt,
    source: c.fromQuiz ? t("Quiz", "Quiz") : c.source === "booking" ? t("Booking link", "Lien de réservation") : c.source === "meta_ads" ? t("Meta ad", "Pub Meta") : c.source === "manual" ? t("Added by hand", "Ajouté à la main") : c.source === "sms" ? t("Texted the studio", "A texté le studio") : (c.source ?? ""),
    createdAt: c.createdAt,
  }));
  return (
    <WindowPage>
      <CrmShell active="contacts">
        <ContactTable lines={lines} />
      </CrmShell>
    </WindowPage>
  );
}
