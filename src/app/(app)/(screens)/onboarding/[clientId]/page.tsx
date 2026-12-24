import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowRight, Check, CreditCard, ExternalLink, FileText, SkipForward, Sparkles, Undo2 } from "lucide-react";
import { WELCOME, displayName, requireRole } from "@/lib/auth";
import { agencyDb } from "@/lib/supabase/agency";
import { signedUrls } from "@/lib/storage";
import { QUESTIONS, readAnswers } from "@/lib/questionnaire";
import { STEPS, currentStep, formatMoney, isSkippable, linkState, stepByKey, stepsDone, stepsSkipped, type OnboardingFacts, type SkippableStep, type StepKey } from "@/lib/onboarding";
import { PLATFORM_LABEL, type ReferencePlatform } from "@/lib/reference-links";
import { Badge, Button, Card, EmptyState, LinkButton, PageHeader, cx } from "@/components/ui";
import { PageFace } from "@/components/analytics/page-face";
import { AutoRefresh } from "@/components/auto-refresh";
import { clientFaces, pictureState } from "@/lib/client-pictures";
import { LocalDate } from "@/components/local-date";
import { markContractSigned, removeContract, setInvoiceStatus, skipOnboardingStep } from "@/app/actions/onboarding";
import { passCard } from "@/app/actions/pay";
import { ChargeInvoice } from "@/components/pay/charge";
import { cardsOf } from "@/lib/pay/cards";
import { lastCharges } from "@/lib/pay/charges";
import { whyFailed } from "@/lib/pay/shape";
import { stripeLink } from "@/lib/pay/stripe";
import { ClientInfosForm, ContractUploadForm, GenerateInvoiceForm, LinkPanel, PackChooser } from "../forms";
import { LaneProgress, StepRail } from "../progress";
import { WindowPage } from "@/components/desktop/window-page";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ clientId: string }> }): Promise<Metadata> {
  const { clientId } = await params;
  const t = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return { title: t("Onboarding", "Accueil client") };
  await requireRole(...WELCOME);
  const { data } = await (await agencyDb()).from("clients").select("name").eq("id", clientId).maybeSingle();
  return { title: data?.name ?? t("Onboarding", "Accueil client") };
}

export default async function ClientOnboardingPage({
  params,
  searchParams,
}: {
  params: Promise<{ clientId: string }>;
  searchParams: Promise<{ step?: string }>;
}) {
  const t = await getT();
  const viewer = await requireRole(...WELCOME);
  const [{ clientId }, { step: askedStep }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) notFound();

  // Sellers and the client service don't read production tables through RLS; the role check above is the gate.
  const admin = await agencyDb();
  const [{ data: client }, { data: progress }, { data: packs }, { data: settings }, { data: invoices }, { data: contracts }, { data: invites }, { data: accounts }, { data: form }, { data: refs }, { data: kit }] =
    await Promise.all([
      admin.from("clients").select("id, name, contact_name, email, phone, address, website, instagram, language, notes, pack_id, seller_id, created_at, picture_handle, picture_at, picture_asked_at").eq("id", clientId).maybeSingle(),
      admin.from("onboardings").select("*").eq("client_id", clientId).maybeSingle(),
      admin.from("packs").select("*").order("sort").order("price_cents"),
      admin.from("studio_settings").select("currency").maybeSingle(),
      admin.from("invoices").select("id, number, status, total_cents, currency, issued_on, due_on, written_by_claude, created_at").eq("client_id", clientId).order("created_at", { ascending: false }),
      admin.from("contracts").select("*").eq("client_id", clientId).order("created_at", { ascending: false }).limit(1),
      admin.from("client_invites").select("*").eq("client_id", clientId).order("created_at", { ascending: false }).limit(1),
      admin.from("profiles").select("id, full_name, email, created_at").eq("client_id", clientId).eq("role", "client"),
      admin.from("brand_questionnaires").select("answers, updated_at").eq("client_id", clientId).maybeSingle(),
      admin.from("reference_videos").select("id, url, platform, note, title, library_id, created_at").eq("client_id", clientId).is("video_id", null).order("created_at"),
      admin.from("brand_kits").select("logo_path, logo_source, colors, fonts").eq("client_id", clientId).maybeSingle(),
    ]);
  if (!client) notFound();

  const invoice = invoices?.find((i) => i.status !== "void") ?? null;
  const contract = contracts?.[0] ?? null;
  const invite = invites?.[0] ?? null;
  const facts: OnboardingFacts = {
    hasInfos: !!(client.contact_name && client.email),
    packId: client.pack_id,
    invoice,
    contract,
    invite,
    hasAccount: !!accounts?.length,
    progress,
  };
  const current = currentStep(facts);
  const done = stepsDone(facts);
  const skipped = stepsSkipped(facts);
  const active: StepKey = STEPS.some((s) => s.key === askedStep) ? (askedStep as StepKey) : current === "done" ? "brand" : current;
  const next = STEPS[STEPS.findIndex((s) => s.key === active) + 1];
  const currency = settings?.currency ?? "CAD";
  const pack = packs?.find((p) => p.id === client.pack_id) ?? null;
  const signed = await signedUrls(
    "brand",
    [kit?.logo_path].filter((p): p is string => !!p),
  );
  const contractUrl = contract ? (await (await agencyDb()).storage.from("contracts").createSignedUrl(contract.storage_path, 60 * 60)).data?.signedUrl : null;
  const answers = readAnswers(form?.answers);
  const link = linkState(invite);
  const face = (await clientFaces()).get(client.id) ?? null;
  // Their card, when the studio takes cards.
  const stripe = await stripeLink(viewer.agencyId);
  const card = stripe ? (await cardsOf(viewer.agencyId, stripe.live)).get(client.id) : null;
  const last = stripe && invoice ? (await lastCharges(viewer.agencyId, stripe.live, [invoice.id])).get(invoice.id) : undefined;
  // They have their account, and the setup is asking them for their card.
  const cardWanted = !!stripe && !card?.card && done.account && current !== "done" && !progress?.card_skipped_at && (stripe.live || !!card?.row.asked_at) && (!contract || contract.status === "signed");

  return (
    <WindowPage>
      {pictureState(client) === "looking" && <AutoRefresh seconds={4} />}
      <PageHeader
        lead={<PageFace src={face} name={client.name} size={60} />}
        eyebrow={<Link href="/onboarding">{t("Onboarding", "Accueil client")}</Link>}
        title={client.name}
        description={[client.contact_name, client.email, client.phone].filter(Boolean).join(" · ") || t("No contact details yet", "Aucune coordonnée pour l'instant")}
        actions={
          <div className="flex items-center gap-3">
            <LaneProgress facts={facts} current={current} />
            {current === "done" ? <Badge tone="success">{t("Finished", "Terminé")}</Badge> : <Badge tone={stepByKey(current).lane === "seller" ? "accent" : "neutral"}>{stepByKey(current).lane === "seller" ? t("Your turn", "À vous") : t("With the client", "Chez le client")}</Badge>}
          </div>
        }
      />
      {!progress && (
        <p className="mb-5 rounded-[14px] bg-warning-soft px-4 py-3 text-[13px] text-warning">{t("This client isn't in onboarding: start it from the Onboarding list.", "Ce client n'est pas en accueil : lancez-le depuis la liste Accueil client.")}</p>
      )}
      <div className="grid gap-6 @min-[64rem]:grid-cols-[250px_1fr]">
        <aside>
          <StepRail clientId={client.id} facts={facts} active={active} current={current} />
        </aside>

        <Card className="min-w-0 p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">
                {stepByKey(active).lane === "seller" ? t("Studio", "Studio") : t("Client", "Client")} · {t(`Step ${STEPS.findIndex((s) => s.key === active) + 1} of 10`, `Étape ${STEPS.findIndex((s) => s.key === active) + 1} sur 10`)}
              </p>
              <h2 className="mt-1 text-[20px] font-bold tracking-tight text-ink">{t(stepByKey(active).label)}</h2>
            </div>
            {isSkippable(active) && skipped[active] ? (
              <span className="flex items-center gap-1 text-[13px] font-semibold text-muted">
                <SkipForward size={15} aria-hidden /> {t("Skipped", "Passée")}
              </span>
            ) : (
              done[active] && (
                <span className="flex items-center gap-1 text-[13px] font-semibold text-success">
                  <Check size={15} strokeWidth={3} aria-hidden /> {t("Done", "Terminé")}
                </span>
              )
            )}
          </div>

          {cardWanted && stepByKey(active).lane === "client" && active === current && (
            <div className="lg-row mb-5 flex flex-wrap items-center gap-3 rounded-[18px] px-4 py-3.5">
              <CreditCard size={20} aria-hidden className="shrink-0 text-accent" />
              <p className="min-w-0 flex-1 basis-[200px] text-[14.5px] text-ink">{t("The client is being asked for their card.", "Le client est à l'étape de la carte.")}</p>
              <form action={passCard}>
                <input type="hidden" name="clientId" value={client.id} />
                <Button variant="ghost">{t("Go on without it", "Continuer sans carte")}</Button>
              </form>
            </div>
          )}

          {active === "infos" && <ClientInfosForm client={client} />}

          {active === "pack" &&
            (packs?.some((p) => p.active) ? (
              <>
                <PackChooser clientId={client.id} packs={(packs ?? []).filter((p) => p.active || p.id === client.pack_id)} currentPackId={client.pack_id} currency={currency} />
                {viewer.role === "admin" && (
                  <p className="mt-4 text-[13px] text-muted">
                    {t("Packs and prices are set in ", "Les forfaits et les prix se règlent dans ")}
                    <Link href="/onboarding/packs" className="text-accent hover:underline">
                      {t("Packs", "Forfaits")}
                    </Link>
                    .
                  </p>
                )}
              </>
            ) : (
              <EmptyState title={t("No packs yet", "Aucun forfait pour l'instant")}>
                {viewer.role === "admin" ? (
                  <>
                    {t("Add the studio's offers in ", "Ajoutez d'abord les offres du studio dans ")}
                    <Link href="/onboarding/packs" className="text-accent hover:underline">
                      {t("Packs", "Forfaits")}
                    </Link>
                    {t(" first.", ".")}
                  </>
                ) : (
                  t("Ask the studio manager to add the offers in Packs.", "Demandez au gestionnaire du studio d'ajouter les offres dans Forfaits.")
                )}
              </EmptyState>
            ))}

          {active === "invoice" &&
            (!pack ? (
              <EmptyState title={t("Choose the pack first", "Choisissez d'abord le forfait")}>{t("The invoice bills the pack's price.", "La facture reprend le prix du forfait.")}</EmptyState>
            ) : (
              <div className="flex flex-col gap-5">
                {invoice ? (
                  <div className="rounded-[16px] bg-white/[0.05] p-5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[13px] text-muted">{t("Invoice", "Facture")} {invoice.number}</p>
                        <p className="mt-1 font-display text-[30px] leading-none font-bold text-ink tabular-nums">{formatMoney(invoice.total_cents, invoice.currency, t.lang)}</p>
                        <p className="mt-1.5 text-[12.5px] text-muted">
                          {pack.name} · {t("taxes included", "taxes incluses")} · <LocalDate value={invoice.created_at} preset="date" prefix={t("issued ", "émise le ")} />
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <Badge tone={invoice.status === "paid" ? "success" : invoice.status === "sent" ? "accent" : "neutral"}>
                          {invoice.status === "paid" ? t("Paid", "Payée") : invoice.status === "sent" ? t("Sent", "Envoyée") : t("Ready to send", "Prête à envoyer")}
                        </Badge>
                        {invoice.written_by_claude && (
                          <span className="flex items-center gap-1 text-[11.5px] text-muted">
                            <Sparkles size={12} aria-hidden /> {t("Worded by the agents", "Rédigée par les agents")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <a href={`/invoices/${invoice.id}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]">
                        <ExternalLink size={14} aria-hidden /> {t("Open the invoice", "Ouvrir la facture")}
                      </a>
                      {invoice.status === "issued" && (
                        <form action={setInvoiceStatus}>
                          <input type="hidden" name="invoiceId" value={invoice.id} />
                          <input type="hidden" name="status" value="sent" />
                          <Button variant="secondary">{t("Mark as sent", "Marquer comme envoyée")}</Button>
                        </form>
                      )}
                      {invoice.status !== "paid" && (
                        <form action={setInvoiceStatus}>
                          <input type="hidden" name="invoiceId" value={invoice.id} />
                          <input type="hidden" name="status" value="paid" />
                          <Button variant="secondary">{t("Mark as paid", "Marquer comme payée")}</Button>
                        </form>
                      )}
                      {viewer.role === "admin" && stripe && card?.card && invoice.status !== "paid" && !last?.busy && (
                        <ChargeInvoice invoiceId={invoice.id} cents={invoice.total_cents} currency={invoice.currency} name={client.name} card={card.card} test={!stripe.live} />
                      )}
                    </div>
                    {last?.busy && <p className="mt-3 text-[14px] text-accent">{t("Payment under way.", "Paiement en cours.")}</p>}
                    {last?.status === "failed" && invoice.status !== "paid" && <p className="mt-3 text-[14px] text-danger">{t(whyFailed(last.problem))}</p>}
                  </div>
                ) : (
                  <p className="text-[13.5px] text-ink-2">
                    {t(
                      `Made from the pack (${pack.name}, ${formatMoney(pack.price_cents, currency, t.lang)}), with taxes, in ${client.language === "en" ? "English" : "French"}. The client also finds it in Documents.`,
                      `Faite à partir du forfait (${pack.name}, ${formatMoney(pack.price_cents, currency, t.lang)}), avec les taxes, en ${client.language === "en" ? "anglais" : "français"}. Le client la retrouve aussi dans Documents.`,
                    )}
                  </p>
                )}
                <GenerateInvoiceForm clientId={client.id} again={!!invoice} />
                {invoice && <p className="text-[12px] text-muted">{t("A new invoice replaces this one (it's kept, marked void).", "Une nouvelle facture remplace celle-ci (conservée, marquée annulée).")}</p>}
              </div>
            ))}
          {active === "invoice" && !invoice && <SkipStep clientId={client.id} step="invoice" skipped={skipped.invoice} t={t} />}

          {active === "contract" &&
            (contract ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-4 rounded-[16px] bg-white/[0.05] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
                  <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#ff453a]/15 text-[#ff6b61]">
                    <FileText size={20} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-ink">{contract.file_name}</p>
                    <p className="text-[12.5px] text-muted">
                      {contract.status === "signed" ? (
                        contract.signed_outside ? (
                          t("Marked as signed by the studio", "Marqué comme signé par le studio")
                        ) : (
                          <>
                            {t("Signed in the app by", "Signé dans l'app par")} {contract.signed_name}
                            {contract.signed_at && <LocalDate value={contract.signed_at} preset="datetime" prefix=", " />}
                          </>
                        )
                      ) : (
                        t("The client signs it after opening their account", "Le client le signe après avoir ouvert son compte")
                      )}
                    </p>
                  </div>
                  <Badge tone={contract.status === "signed" ? "success" : "warning"}>{contract.status === "signed" ? t("Signed", "Signé") : t("Awaiting signature", "En attente de signature")}</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  {contractUrl && (
                    <a href={contractUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/[0.08] px-4 text-[13.5px] font-medium text-ink hover:bg-white/[0.13]">
                      <ExternalLink size={14} aria-hidden /> {t("Open the PDF", "Ouvrir le PDF")}
                    </a>
                  )}
                  {contract.status !== "signed" && (
                    <form action={markContractSigned}>
                      <input type="hidden" name="contractId" value={contract.id} />
                      <Button variant="secondary">{t("It's signed (on paper)", "Il est signé (sur papier)")}</Button>
                    </form>
                  )}
                  {!(contract.status === "signed" && !contract.signed_outside) && (
                    <form action={removeContract}>
                      <input type="hidden" name="contractId" value={contract.id} />
                      <Button variant="ghost">{t("Replace the file", "Remplacer le fichier")}</Button>
                    </form>
                  )}
                </div>
              </div>
            ) : (
              <ContractUploadForm clientId={client.id} />
            ))}
          {active === "contract" && !contract && <SkipStep clientId={client.id} step="contract" skipped={skipped.contract} t={t} />}

          {active === "link" && (
            <div className="flex flex-col gap-5">
              {invite && link !== "none" && (
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-ink-2">
                  <span>
                    {t("Link:", "Lien :")}{" "}
                    <strong className="text-ink">
                      {link === "active" ? t("open", "actif") : link === "used" ? t("used", "utilisé") : link === "expired" ? t("expired", "expiré") : t("replaced", "remplacé")}
                    </strong>
                  </span>
                  {invite.sent_at && <LocalDate value={invite.sent_at} preset="datetime" prefix={t("Sent ", "Envoyé le ")} />}
                  {link === "active" && <LocalDate value={invite.expires_at} preset="date" prefix={t("Works until ", "Valide jusqu'au ")} />}
                  {invite.opened_at && <LocalDate value={invite.opened_at} preset="datetime" prefix={t("Opened ", "Ouvert le ")} />}
                </div>
              )}
              {accounts?.length ? (
                <p className="text-[13.5px] text-success">{t("The client has opened their account: the link's job is done.", "Le client a ouvert son compte : le lien a fait son travail.")}</p>
              ) : !client.email ? (
                <EmptyState title={t("Add the client's email first", "Ajoutez d'abord le courriel du client")}>{t("The link goes to them by email or text.", "Le lien lui est envoyé par courriel ou texto.")}</EmptyState>
              ) : (
                <LinkPanel
                  clientId={client.id}
                  contactName={client.contact_name ?? client.name}
                  email={client.email}
                  language={client.language}
                  sellerName={displayName(viewer)}
                  hasActiveLink={link === "active"}
                />
              )}
            </div>
          )}

          {active === "opened" && (
            <ClientStatus
              ok={done.opened}
              yes={invite?.opened_at ? <LocalDate value={invite.opened_at} preset="datetime" prefix={t("Opened the link ", "Lien ouvert le ")} /> : t("Opened the link", "Lien ouvert")}
              no={t("Waiting for the client to open the link.", "En attente de l'ouverture du lien par le client.")}
            />
          )}

          {active === "account" &&
            (accounts?.length ? (
              <ul className="flex flex-col gap-2">
                {accounts.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-[14px] bg-white/[0.05] px-4 py-3">
                    <PageFace src={face} name={a.full_name ?? a.email} size={34} />
                    <div>
                      <p className="text-[14px] font-medium text-ink">{a.full_name ?? a.email}</p>
                      <p className="text-[12.5px] text-muted">
                        {a.email} · <LocalDate value={a.created_at} preset="date" prefix={t("since ", "depuis le ")} />
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <ClientStatus ok={false} yes="" no={t("Waiting for the client to open their account from the link.", "En attente de l'ouverture du compte par le client.")} />
            ))}

          {active === "questions" &&
            (Object.keys(answers).length ? (
              <dl className="flex flex-col divide-y divide-white/[0.07]">
                {QUESTIONS.filter((q) => answers[q.key]).map((q) => (
                  <div key={q.key} className="py-3">
                    <dt className="text-[12px] font-semibold tracking-wide text-muted uppercase">{t(q.label)}</dt>
                    <dd className="mt-1 text-[13.5px] whitespace-pre-line text-ink">{answers[q.key]}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <ClientStatus ok={false} yes="" no={t("The client answers the questions one at a time after opening their account.", "Le client répond aux questions une à une après avoir ouvert son compte.")} />
            ))}

          {active === "references" &&
            (refs?.length ? (
              <ul className="flex flex-col gap-2">
                {refs.map((r) => (
                  <li key={r.id} className="flex items-start gap-3 rounded-[14px] bg-white/[0.05] px-4 py-3">
                    <Badge>{PLATFORM_LABEL[r.platform as ReferencePlatform] ? t(PLATFORM_LABEL[r.platform as ReferencePlatform]) : t("Link", "Lien")}</Badge>
                    <div className="min-w-0 flex-1">
                      <a href={r.url} target="_blank" rel="noreferrer" className="block truncate text-[13.5px] font-medium text-ink hover:text-accent">
                        {r.title ?? r.url}
                      </a>
                      {r.note && <p className="mt-0.5 text-[12.5px] text-muted">“{r.note}”</p>}
                      {r.library_id && <p className="mt-0.5 text-[11.5px] text-muted">{t("From the studio's library", "De la bibliothèque du studio")}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <ClientStatus ok={false} yes="" no={t("The client picks videos from the library or pastes their own links.", "Le client choisit des vidéos dans la bibliothèque ou colle ses propres liens.")} />
            ))}

          {active === "brand" &&
            (progress?.brand_done_at ? (
              <div className="flex flex-wrap items-center gap-6">
                {kit?.logo_path && signed.get(kit.logo_path) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={signed.get(kit.logo_path)} alt={t(`${client.name} logo`, `Logo de ${client.name}`)} className="h-36 w-64 rounded-[16px] bg-white object-contain p-5" />
                ) : null}
                <div className="flex flex-col gap-2">
                  {kit?.logo_path ? (
                    <Badge tone="success">{kit.logo_source === "created" ? t("Logo drawn from their idea", "Logo dessiné à partir de son idée") : t("Logo uploaded", "Logo téléversé")}</Badge>
                  ) : (
                    <Badge tone="warning">{t("Logo to make: asked of the design team", "Logo à faire : demandé à l'équipe design")}</Badge>
                  )}
                  {!!kit?.colors?.length && (
                    <div className="flex gap-1.5">
                      {kit.colors.map((c) => (
                        <span key={c} title={c} className="h-6 w-6 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]" style={{ background: c }} />
                      ))}
                    </div>
                  )}
                  {!!kit?.fonts?.length && <p className="text-[13px] text-muted">{kit.fonts.join(", ")}</p>}
                  {viewer.role === "admin" && (
                    <Link href={`/clients/${client.id}`} className="text-[13px] text-accent hover:underline">
                      {t("Open the client folder", "Ouvrir le dossier du client")}
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <ClientStatus ok={false} yes="" no={t("Last step: the client uploads their logo, or has one drawn.", "Dernière étape : le client téléverse son logo, ou en fait dessiner un.")} />
            ))}

          {next && done[active] && (
            <div className="mt-7 flex justify-end border-t border-white/[0.07] pt-5">
              <LinkButton href={`/onboarding/${client.id}?step=${next.key}`} variant="secondary">
                {next.lane === "client" && stepByKey(active).lane === "seller" ? t("See the client's steps", "Voir les étapes du client") : t(`Next: ${next.label.en}`, `Suivant : ${next.label.fr}`)} <ArrowRight size={15} aria-hidden />
              </LinkButton>
            </div>
          )}
        </Card>
      </div>
    </WindowPage>
  );
}

// Skip the invoice or the contract (not needed for this client), or bring the step back.
function SkipStep({ clientId, step, skipped, t }: { clientId: string; step: SkippableStep; skipped: boolean; t: T }) {
  const invoice = step === "invoice";
  return (
    <form action={skipOnboardingStep} className={cx("mt-6 flex flex-wrap items-center justify-between gap-3", !skipped && "border-t border-white/[0.07] pt-5")}>
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="step" value={step} />
      {skipped && <input type="hidden" name="undo" value="1" />}
      <p className="text-[13px] text-muted">
        {skipped
          ? invoice
            ? t("Skipped: no invoice for this client. You can still make one later.", "Étape passée : pas de facture pour ce client. Vous pouvez quand même en créer une plus tard.")
            : t("Skipped: no contract for this client. You can still add one later.", "Étape passée : pas de contrat pour ce client. Vous pouvez quand même en ajouter un plus tard.")
          : invoice
            ? t("No invoice needed for this client?", "Pas besoin de facture pour ce client ?")
            : t("No contract needed for this client?", "Pas besoin de contrat pour ce client ?")}
      </p>
      <Button variant="ghost">
        {skipped ? <Undo2 size={15} aria-hidden /> : <SkipForward size={15} aria-hidden />} {skipped ? t("Bring the step back", "Reprendre l'étape") : t("Skip this step", "Passer cette étape")}
      </Button>
    </form>
  );
}

function ClientStatus({ ok, yes, no }: { ok: boolean; yes: React.ReactNode; no: string }) {
  return (
    <p className={cx("flex items-center gap-2 text-[14px]", ok ? "text-success" : "text-muted")}>
      {ok ? <Check size={16} strokeWidth={3} aria-hidden /> : <span className="h-2 w-2 rounded-full bg-white/25" aria-hidden />}
      {ok ? yes : no}
    </p>
  );
}
