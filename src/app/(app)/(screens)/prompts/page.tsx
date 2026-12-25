import { requireApp } from "@/lib/brand-server";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { namesTools } from "@/lib/brand";
import { getBrand } from "@/lib/brand-server";
import { createClient } from "@/lib/supabase/server";
import { PROMPT_MOTION_TAGS } from "@/lib/motion-prompts";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { deleteMotionPrompt } from "@/app/actions/prompts";
import { AddPromptForm } from "./forms";
import { DeleteButton } from "@/components/delete-button";
import { WindowPage } from "@/components/desktop/window-page";
import { categoryLabel } from "@/lib/design-templates";
import { getT } from "@/lib/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Motion prompts", "Prompts d'animation") };
}

const slug = (tag: string) => tag.toLowerCase().replace(/\s+/g, "-");

export default async function PromptsPage() {
  const t = await getT();
  await requireApp("prompts");
  await requireRole("admin", "editor");
  // The first studio's team reads which AI made these videos; another studio's doesn't.
  const named = namesTools(await getBrand());
  const supabase = await createClient();
  const { data: prompts } = await supabase.from("motion_prompts").select("*").order("created_at", { ascending: false });

  return (
    <WindowPage>
      <PageHeader
        title={t("Motion prompts", "Prompts d'animation")}
        description={t(
          `Prompts that made great motion videos${named ? " with Claude" : ""}. The scriptwriter adapts the ones that fit each video.`,
          `Des prompts qui ont donné de superbes vidéos animées${named ? " avec Claude" : ""}. Le scénariste adapte ceux qui conviennent à chaque vidéo.`,
        )}
      />
      <div className="grid gap-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title={t("The library", "La bibliothèque")} description={prompts?.length ? t(`${prompts.length} saved`, `${prompts.length} ${prompts.length <= 1 ? "enregistré" : "enregistrés"}`) : undefined} />
          {!prompts?.length ? (
            <div className="p-5">
              <EmptyState title={t("Nothing saved yet", "Rien d'enregistré")}>{t("Save the Prompt Motion prompts you like: the scriptwriter uses them from the next script.", "Enregistrez les prompts de Prompt Motion qui vous plaisent : le scénariste s'en sert dès le prochain script.")}</EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {prompts.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{p.title}</span>
                    <Badge tone={p.kind === "skill" ? "accent" : "neutral"}>{p.kind === "skill" ? t("Skill", "Compétence") : t("Prompt", "Prompt")}</Badge>
                    {p.tags.map((tag) => (
                      <span key={tag} className="text-xs text-muted">
                        #{t(categoryLabel(tag))}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 text-[13px] text-muted">
                    {p.creator && <span>{t(`by ${p.creator}`, `par ${p.creator}`)}</span>}
                    {p.source_url && (
                      <a href={p.source_url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                        {t("Source", "Source")}
                      </a>
                    )}
                    <LocalDate value={p.created_at} preset="date" prefix={t("Saved ", "Enregistré le ")} />
                  </div>
                  {p.notes && <p className="text-[13px] text-ink-2">{p.notes}</p>}
                  <details>
                    <summary className="cursor-pointer text-[13px] text-ink-2">{t("The prompt", "Le prompt")}</summary>
                    <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-2 p-3 font-mono text-[12.5px] leading-relaxed text-ink-2">{p.prompt}</pre>
                  </details>
                  <DeleteButton action={deleteMotionPrompt} field="promptId" id={p.id} className="self-start" label={t("Delete", "Supprimer")} ask={t("Delete this prompt? It can't be undone.", "Supprimer ce prompt ? C'est définitif.")} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader
              title={t("Save a prompt", "Enregistrer un prompt")}
              description={t("On Prompt Motion, press Copy under a prompt and paste it here with the page's link.", "Sur Prompt Motion, cliquez sur Copier sous un prompt et collez-le ici avec le lien de la page.")}
            />
            <div className="p-5">
              <AddPromptForm
                tags={PROMPT_MOTION_TAGS.map((tag) => ({ value: tag, label: t(categoryLabel(tag)) }))}
                titleExample={named ? t("Claude motion designer showreel", "Démo de motion design Claude") : t("Motion designer showreel", "Démo de motion design")}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Prompt Motion"
              description={t(
                `Motion videos${named ? " made with Claude" : ""} and their prompts. The site doesn't allow AI tools to collect them, so the team picks the best.`,
                `Des vidéos animées${named ? " faites avec Claude" : ""} et leurs prompts. Le site interdit leur collecte par des outils d'IA : l'équipe choisit les meilleurs.`,
              )}
            />
            <div className="flex flex-wrap gap-2 p-5 text-[13px]">
              <a href="https://prompt-motion.com" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                {t("All videos", "Toutes les vidéos")}
              </a>
              <a href="https://prompt-motion.com/templates" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                {t("Templates", "Modèles")}
              </a>
              {PROMPT_MOTION_TAGS.map((tag) => (
                <a key={tag} href={`https://prompt-motion.com/tags/${slug(tag)}`} target="_blank" rel="noreferrer" className="text-ink-2 hover:text-accent">
                  #{t(categoryLabel(tag))}
                </a>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </WindowPage>
  );
}
