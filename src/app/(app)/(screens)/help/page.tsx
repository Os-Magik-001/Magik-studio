import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, CircleHelp, Inbox, Keyboard, LayoutGrid, MousePointer2, Phone } from "lucide-react";
import { displayName, getViewer } from "@/lib/auth";
import { faqFor, tipsFor } from "@/lib/guide";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { IconChip } from "@/components/analytics/figures";
import { WindowPage } from "@/components/desktop/window-page";
import { AnswerForm, AskForm } from "./help-forms";
import { getAgency } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l, type L } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Help", "Aide") };
}

// The questions and tips live with Motchi's guide (@/lib/guide), so the two always agree.
const TIP_CARDS: { icon: typeof LayoutGrid; title: L; tip: keyof ReturnType<typeof tipsFor> }[] = [
  { icon: MousePointer2, title: l("Windows", "Fenêtres"), tip: "windows" },
  { icon: LayoutGrid, title: l("Mission Control", "Mission Control"), tip: "mission" },
  { icon: Keyboard, title: l("Search", "Recherche"), tip: "search" },
];

const TOPIC: Record<string, L> = { question: l("Question", "Question"), problem: l("Problem", "Problème"), idea: l("Idea", "Idée"), billing: l("Billing", "Facturation") };

export default async function HelpPage() {
  const t = await getT();
  const viewer = await getViewer();
  const { brand, franchise } = await getAgency();
  const supabase = await createClient();
  const [{ data: mine }, { data: inbox }] = await Promise.all([
    supabase.from("help_requests").select("id, topic, body, status, created_at").eq("user_id", viewer.id).order("created_at", { ascending: false }).limit(10),
    viewer.role === "admin"
      ? supabase.from("help_requests").select("id, topic, body, page, status, created_at, user:profiles!help_requests_user_id_fkey(full_name, email)").eq("status", "open").order("created_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: null }),
  ]);
  return (
    <WindowPage>
      <PageHeader
        title={t("Help", "Aide")}
        description={t(`How ${brand.product} works, common questions, and a way to reach the studio.`, `Comment fonctionne ${brand.product}, les questions fréquentes et un moyen de joindre le studio.`)}
      />

      {inbox && (
        <Card className="mb-6">
          <CardHeader
            title={`${t("Inbox", "Boîte de réception")}${inbox.length ? ` · ${inbox.length}` : ""}`}
            description={t("Questions sent from Help. Your answer reaches them as a notification.", "Les questions envoyées depuis l'Aide. Votre réponse leur arrive en notification.")}
          />
          {inbox.length ? (
            <ul className="divide-y divide-white/[0.07]">
              {inbox.map((r) => (
                <li key={r.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                    <Inbox size={14} aria-hidden />
                    <span className="font-medium text-ink">{r.user ? displayName(r.user) : t("Someone", "Quelqu'un")}</span>
                    <Badge tone="accent">{TOPIC[r.topic] ? t(TOPIC[r.topic]) : r.topic}</Badge>
                    <LocalDate value={r.created_at} preset="short" />
                    {r.page && (
                      <span className="truncate">
                        · {t("from", "depuis")} {r.page}
                      </span>
                    )}
                  </div>
                  <p className="text-[13.5px] whitespace-pre-line text-ink-2">{r.body}</p>
                  <AnswerForm id={r.id} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-5 text-[13.5px] text-muted">{t("Nothing waiting.", "Rien en attente.")}</p>
          )}
        </Card>
      )}

      <div className="grid gap-3 @min-[48rem]:grid-cols-3">
        {TIP_CARDS.map((tip) => (
          <section key={tip.title.en} className="frost rounded-[16px] p-4">
            <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-ink">
              <tip.icon size={17} aria-hidden />
            </span>
            <h2 className="text-[14px] font-semibold text-ink">{t(tip.title)}</h2>
            <p className="mt-1 text-[13px] text-muted">{tipsFor(t.lang)[tip.tip]}</p>
          </section>
        ))}
      </div>

      <div className="mt-6 grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title={t("Questions people ask", "Questions fréquentes")} />
          <div className="divide-y divide-white/[0.07]">
            {faqFor(viewer.role, brand, t.lang, { platform: viewer.platformAdmin, franchise: !!franchise }).map(([q, a]) => (
              <details key={q} className="group px-5 py-3.5">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-[14px] font-medium text-ink">
                  <CircleHelp size={15} className="shrink-0 text-accent" aria-hidden />
                  {q}
                </summary>
                <p className="mt-2 pl-[23px] text-[13.5px] text-ink-2">{a}</p>
              </details>
            ))}
          </div>
        </Card>
        <div className="flex flex-col gap-6">
          {viewer.role === "client" && !brand.hiddenApps.includes("service") && (
            <Link href="/service" className="lg flex items-center gap-3.5 rounded-[24px] p-4 pr-5 transition-colors hover:bg-white/[0.04]">
              <IconChip icon={<Phone />} tone="green" size={44} />
              <span className="min-w-0 flex-1 text-[17px] font-semibold tracking-[-0.01em] text-ink">{t("Rather talk? We'll call you", "Plutôt parler ? On vous appelle")}</span>
              <ChevronRight size={19} className="shrink-0 text-muted/60" aria-hidden />
            </Link>
          )}
          <Card>
            <CardHeader title={t("Ask the studio", "Écrire au studio")} description={t("We answer in your notifications, usually the same day.", "Nous répondons dans vos notifications, souvent le jour même.")} />
            <div className="p-5">
              <AskForm />
            </div>
          </Card>
          {mine && mine.length > 0 && (
            <Card>
              <CardHeader title={t("Your messages", "Vos messages")} />
              <ul className="divide-y divide-white/[0.07]">
                {mine.map((m) => (
                  <li key={m.id} className="px-5 py-3">
                    <div className="flex items-center gap-2 text-[12px] text-muted">
                      <LocalDate value={m.created_at} preset="short" />
                      <Badge tone={m.status === "open" ? "accent" : "success"}>{m.status === "open" ? t("Waiting", "En attente") : m.status === "answered" ? t("Answered", "Répondu") : t("Closed", "Fermé")}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-3 text-[13px] text-ink-2">{m.body}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </WindowPage>
  );
}
