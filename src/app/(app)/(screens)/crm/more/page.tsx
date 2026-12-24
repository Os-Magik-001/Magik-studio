import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, FileText, History, Mail, Megaphone, MessageCircleMore, Phone } from "lucide-react";
import { IconChip } from "@/components/analytics/figures";
import { WindowPage } from "@/components/desktop/window-page";
import { bookingCalendar, crmViewer } from "@/lib/crm/data";
import type { Tone } from "@/lib/analytics/tones";
import { getT } from "@/lib/i18n-server";
import { isReady, phoneLine } from "@/lib/phone/line";
import { readable } from "@/lib/phone/number";
import { CrmShell } from "../shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("More", "Plus") };
}

// The clock, read once per request.
const nowMs = () => Date.now();

type Row = { href: string; icon: ReactNode; tone: Tone; name: string; say: string; state: string; on: boolean };

// The rest of the CRM, like an iPhone's settings: one line each, with where it stands.
export default async function MorePage() {
  const [{ viewer, db }, t] = await Promise.all([crmViewer(), getT()]);
  const admin = viewer.role === "admin";
  const week = new Date(nowMs() - 7 * 86_400_000).toISOString();
  let calls = db.from("lead_calls").select("id", { count: "exact", head: true }).gte("called_at", week);
  if (!admin) calls = calls.eq("seller_id", viewer.id);
  const [{ count: made }, calendar, { count: pages }, { data: box }, { data: zoho }, line, { data: agent }] = await Promise.all([
    calls,
    bookingCalendar(db, { profileId: viewer.id }),
    db.from("lead_sources").select("id", { count: "exact", head: true }).eq("active", true),
    db.from("mail_boxes").select("address, problem").eq("user_id", viewer.id).maybeSingle(),
    db.from("zoho_links").select("connected_at").maybeSingle(),
    phoneLine(viewer.agencyId),
    db.from("text_agents").select("active").maybeSingle(),
  ]);
  const off = t("Set up", "À configurer");
  const groups: Row[][] = [
    [
      { href: "/crm/calls", icon: <History />, tone: "green", name: t("Call log", "Journal des appels"), say: admin ? t("Every seller's calls, and your comments", "Les appels de chaque vendeur, et vos commentaires") : t("Your calls, and your manager's comments", "Vos appels, et les commentaires du gestionnaire"), state: t(`${made ?? 0} this week`, `${made ?? 0} cette semaine`), on: true },
      { href: "/crm/booking", icon: <CalendarDays />, tone: "red", name: t("My calendar", "Mon calendrier"), say: t("Your link: people pick a time on their own", "Votre lien : les gens choisissent leur heure"), state: calendar?.active ? t("On", "Activé") : off, on: !!calendar?.active },
    ],
    [
      { href: "/crm/agent", icon: <MessageCircleMore />, tone: "green", name: t("Text agent", "Agent de textos"), say: t("Texts each new lead on its own", "Texte chaque nouveau lead tout seul"), state: agent?.active ? t("On", "Activé") : t("Off", "Désactivé"), on: !!agent?.active },
      { href: "/crm/ads", icon: <Megaphone />, tone: "blue", name: t("Meta ads", "Pubs Meta"), say: t("Leads from Facebook and Instagram, straight into Call", "Les leads de Facebook et Instagram, directement dans Appeler"), state: pages ? t(`${pages} ${pages === 1 ? "Page" : "Pages"} connected`, `${pages} ${pages === 1 ? "Page connectée" : "Pages connectées"}`) : off, on: !!pages },
      { href: "/crm/mail", icon: <Mail />, tone: "aqua", name: t("Emails", "Courriels"), say: t("Your Outlook, in each contact's file", "Votre Outlook, dans le dossier de chaque contact"), state: box?.problem ? t("Sign in again", "À reconnecter") : box ? t("Connected", "Connecté") : off, on: !!box && !box.problem },
      ...(admin
        ? [
            { href: "/crm/phone", icon: <Phone />, tone: "green", name: t("Phone", "Téléphone"), say: t("The studio's number, to call and text from the app", "Le numéro du studio, pour appeler et texter depuis l'app"), state: isReady(line) ? readable(line!.number!) : off, on: isReady(line) } as Row,
            { href: "/crm/zoho", icon: <FileText />, tone: "orange", name: t("Zoho", "Zoho"), say: t("Quotes go there for the invoice", "Les soumissions y passent pour la facture"), state: zoho?.connected_at ? t("Connected", "Connecté") : off, on: !!zoho?.connected_at } as Row,
          ]
        : []),
    ],
  ];
  return (
    <WindowPage>
      <CrmShell active="more">
        <div className="mx-auto flex w-full max-w-[820px] flex-col gap-6">
          {groups.map((rows, i) => (
            <ul key={i} className="lg crm-group">
              {rows.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="crm-line">
                    <IconChip icon={r.icon} tone={r.tone} size={46} />
                    <span className="crm-line-in">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[18px] font-semibold text-ink">{r.name}</span>
                        <span className="mt-0.5 block text-[15px] leading-snug text-ink-2">{r.say}</span>
                        <span className={r.on ? "mt-1 block text-[15px] text-muted @min-[44rem]:hidden" : "mt-1 block text-[15px] font-medium text-accent @min-[44rem]:hidden"}>{r.state}</span>
                      </span>
                      <span className={r.on ? "hidden shrink-0 text-[16px] text-muted @min-[44rem]:block" : "hidden shrink-0 text-[16px] font-medium text-accent @min-[44rem]:block"}>{r.state}</span>
                      <ChevronRight size={20} className="shrink-0 text-muted/70" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </CrmShell>
    </WindowPage>
  );
}
