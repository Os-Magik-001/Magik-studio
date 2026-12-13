"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select, Textarea } from "@/components/ui";
import { Field, TzOffset } from "@/components/field";
import { ScriptField } from "@/components/script-field";
import { TypographyPicker } from "@/components/typography/typography-picker";
import { Uploader } from "@/components/uploader";
import { useBrand } from "@/components/brand";
import { namesTools, notConnected } from "@/lib/brand";
import { ASPECTS, FORMAT_LABEL, type ScriptStatus } from "@/lib/workflow";
import type { Typography } from "@/lib/typography";
import { markDelivered, scheduleShoot, updateVideo } from "@/app/actions/studio";
import {
  addDriveFootage,
  directMotion,
  draftScriptWithClaude,
  fastTrackScript,
  launchEdit,
  markFootageComplete,
  registerDraftVersion,
  registerFootage,
  reviseScriptWithClaude,
  saveDesignTemplates,
  approveScriptForClient,
  saveScript,
  sendScriptToClient,
} from "@/app/actions/workflow";
import { useT } from "@/components/i18n";

type Person = { id: string; name: string };

export function VideoDetailsForm({
  isAdmin,
  video,
  editors,
  videographers,
}: {
  isAdmin: boolean;
  video: {
    id: string;
    title: string;
    brief: string;
    dueOn: string;
    format: string;
    aspect: string;
    editorId: string;
    videographerId: string;
  };
  editors: Person[];
  videographers: Person[];
}) {
  const t = useT();
  return (
    <ActionForm action={updateVideo} className="flex flex-col gap-4">
      <input type="hidden" name="videoId" value={video.id} />
      <Field label={t("Title", "Titre")}>
        <Input name="title" defaultValue={video.title} required />
      </Field>
      <Field label={t("Client brief", "Brief du client")} hint={t("The scriptwriter writes the script from this.", "Le scénariste écrit le script à partir de celui-ci.")}>
        <Textarea name="brief" rows={5} defaultValue={video.brief} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("Format", "Format")}>
          <Select name="format" defaultValue={video.format}>
            {Object.entries(FORMAT_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {t(l)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Aspect", "Ratio")}>
          <Select name="aspect" defaultValue={video.aspect}>
            {ASPECTS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t("Due date", "Date d'échéance")}>
        <Input name="dueOn" type="date" defaultValue={video.dueOn} />
      </Field>
      {isAdmin && (
        <>
          <Field label={t("Editor", "Monteur")}>
            <Select name="editorId" defaultValue={video.editorId}>
              <option value="">{t("Unassigned", "Non assigné")}</option>
              {editors.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          {videographers.length > 0 && (
            <Field label={t("Videographer", "Vidéaste")}>
              <Select name="videographerId" defaultValue={video.videographerId}>
                <option value="">{t("Unassigned", "Non assigné")}</option>
                {videographers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </>
      )}
      <SubmitButton variant="secondary">{t("Save details", "Enregistrer")}</SubmitButton>
    </ActionForm>
  );
}

export function ScriptEditor({
  videoId,
  body,
  shots,
  status,
  hasBrief,
  claudeReady,
  draftedByClaude,
  editPrompt,
  hasStrategy,
  version,
  designed,
  collapsed = false,
  canApprove = false,
}: {
  videoId: string;
  body: string;
  shots: string;
  status: ScriptStatus;
  hasBrief: boolean;
  claudeReady: boolean;
  draftedByClaude: boolean;
  editPrompt: string;
  hasStrategy: boolean;
  // Changes when the script changed outside this form (a revision, a restore, the fast track).
  version: string;
  // The motion director designs the scenes after the scriptwriter.
  designed: boolean;
  // The script reads above the form: its text fields fold away until someone edits it.
  collapsed?: boolean;
  // The studio manager may approve it in the client's place.
  canApprove?: boolean;
}) {
  const brand = useBrand();
  const t = useT();
  // Remount the textareas after Claude writes a new draft, or the script changed elsewhere.
  const [key, setKey] = useState(0);
  return (
    <div className="flex flex-col gap-5">
      <ActionForm action={draftScriptWithClaude} onSuccess={() => setKey((k) => k + 1)} className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4">
        <input type="hidden" name="videoId" value={videoId} />
        <div className="flex flex-col gap-3 @min-[40rem]:flex-row @min-[40rem]:items-end">
          <Field label={t("Notes for the scriptwriter (optional)", "Notes pour le scénariste (facultatif)")} className="flex-1">
            <Input name="notes" placeholder={t("Keep it under 45 seconds, open on the product", "Moins de 45 secondes, ouvrir sur le produit")} />
          </Field>
          <SubmitButton
            pendingText={
              designed
                ? t("The scriptwriter, then the motion director, are working (about two minutes)…", "Le scénariste, puis le directeur motion, travaillent (environ deux minutes)…")
                : t("The scriptwriter is working (about a minute)…", "Le scénariste travaille (environ une minute)…")
            }
            variant="secondary"
          >
            <Sparkles size={14} aria-hidden /> {body ? t("Rewrite with the scriptwriter", "Réécrire avec le scénariste") : t("Write with the scriptwriter", "Écrire avec le scénariste")}
          </SubmitButton>
        </div>
        <p className="mt-2 text-xs text-muted">
          {hasStrategy
            ? t("The script, the shoot plan and the edit prompt, from the brand strategy, the research and the references.", "Le script, le plan de tournage et le prompt de montage, à partir de la stratégie de marque, de la recherche et des références.")
            : t("The script, the shoot plan and the edit prompt, from the brief and the references. Run the brand strategist for sharper scripts.", "Le script, le plan de tournage et le prompt de montage, à partir du brief et des références. Lancez le stratège de marque pour des scripts plus précis.")}
        </p>
        {!hasBrief && <p className="mt-2 text-xs text-muted">{t("Add the client brief in Details first.", "Ajoutez d'abord le brief du client dans Détails.")}</p>}
        {!claudeReady && (
          <p className="mt-2 text-xs text-warning">{notConnected(brand)}</p>
        )}
      </ActionForm>

      <details open={!collapsed} className="group rounded-xl border border-white/[0.07] p-4 open:pb-5">
        <summary className="cursor-pointer text-[13px] font-medium text-ink">
          {collapsed
            ? t("Edit the script, the shot list and the edit prompt by hand", "Modifier à la main le script, la liste de plans et le prompt de montage")
            : t("The script, the shot list and the edit prompt", "Le script, la liste de plans et le prompt de montage")}
        </summary>
        <ActionForm key={`${key}:${version}`} action={saveScript} className="mt-4 flex flex-col gap-4">
          <input type="hidden" name="videoId" value={videoId} />
          <Field label={draftedByClaude ? t("Script (drafted by the scriptwriter)", "Script (écrit par le scénariste)") : t("Script", "Script")}>
            <ScriptField name="body" rows={14} defaultValue={body} className="font-mono text-[13px]" />
          </Field>
          <Field label={t("Shot list", "Liste de plans")} hint={t("One shot per line. The videographer ticks these off on set.", "Un plan par ligne. Le vidéaste les coche sur le plateau.")}>
            <Textarea name="shots" rows={6} defaultValue={shots} />
          </Field>
          <Field
            label={t("Edit prompt", "Prompt de montage")}
            hint={t("What the engine is told when it edits this video. It starts once the footage is marked complete.", "Ce que le moteur reçoit pour monter cette vidéo. Il démarre dès que les images sont marquées complètes.")}
          >
            <Textarea name="editPrompt" rows={6} defaultValue={editPrompt} className="text-[13px]" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <SubmitButton variant="secondary">{t("Save script", "Enregistrer le script")}</SubmitButton>
          </div>
        </ActionForm>
      </details>

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-start gap-3">
          <ActionForm action={sendScriptToClient}>
            <input type="hidden" name="videoId" value={videoId} />
            <SubmitButton pendingText={t("Sending…", "Envoi…")}>
              {status === "client_review" ? t("Resend to client", "Renvoyer au client") : t("Send to client for approval", "Envoyer au client pour approbation")}
            </SubmitButton>
          </ActionForm>
          {canApprove && body.trim() && (status === "draft" || status === "client_review") && (
            <ActionForm action={approveScriptForClient}>
              <input type="hidden" name="videoId" value={videoId} />
              <SubmitButton variant="secondary" pendingText={t("Approving…", "Approbation…")}>
                {t("Skip the client's approval", "Passer l'approbation du client")}
              </SubmitButton>
            </ActionForm>
          )}
        </div>
        <span className="text-xs text-muted">
          {t("Save your edits first. The client sees the last saved version.", "Enregistrez d'abord vos modifications. Le client voit la dernière version enregistrée.")}
          {canApprove && t(" Skipping their approval counts as the studio's approval.", " Passer son approbation vaut approbation du studio.")}
        </span>
      </div>
    </div>
  );
}

// Notes for the scriptwriter on what it delivered: it changes only that, and each round joins
// the thread above.
export function ReviseScriptForm({ videoId, clientNote, approvedByClient }: { videoId: string; clientNote: string | null; approvedByClient: boolean }) {
  const t = useT();
  return (
    <ActionForm action={reviseScriptWithClaude} resetOnSuccess className="mt-4 flex flex-col gap-3">
      <input type="hidden" name="videoId" value={videoId} />
      <Field
        label={t("What should change?", "Que faut-il changer?")}
        hint={
          approvedByClient
            ? t("The client approved this script: if its text changes, it goes back to them for approval.", "Le client a approuvé ce script : si son texte change, il lui sera renvoyé pour approbation.")
            : undefined
        }
      >
        <Textarea name="request" rows={3} placeholder={t("Make the hook a question, cut scene 3, end on the offer, a faster edit", "Accroche en question, couper la scène 3, finir sur l'offre, un montage plus rapide")} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton pendingText={t("The scriptwriter is making the changes (about a minute)…", "Le scénariste fait les modifications (environ une minute)…")} variant="secondary">
          <Sparkles size={14} aria-hidden /> {t("Ask for changes", "Demander des modifications")}
        </SubmitButton>
        {clientNote && (
          <SubmitButton name="useClientNote" value="1" variant="ghost" pendingText="…">
            {t("Apply the client's changes", "Appliquer les modifications du client")}
          </SubmitButton>
        )}
      </div>
    </ActionForm>
  );
}

export function ScheduleShootForm({ videoId }: { videoId: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-left text-[13px] font-medium text-accent">
        + {t("Schedule a shoot", "Planifier un tournage")}
      </button>
    );
  }
  return (
    <ActionForm action={scheduleShoot} resetOnSuccess onSuccess={() => setOpen(false)} className="flex flex-col gap-3">
      <input type="hidden" name="videoId" value={videoId} />
      <TzOffset />
      <Field label={t("Starts", "Début")}>
        <Input name="startsAt" type="datetime-local" required />
      </Field>
      <Field label={t("Ends", "Fin")}>
        <Input name="endsAt" type="datetime-local" />
      </Field>
      <Field label={t("Place", "Lieu")}>
        <Input name="location" placeholder={t("Studio B, 12 Main St", "Studio B, 12 rue Principale")} />
      </Field>
      <Field label={t("What's needed", "Matériel requis")}>
        <Textarea name="needs" rows={3} placeholder={t("Gimbal, two lav mics, product samples", "Stabilisateur, deux micros-cravates, échantillons du produit")} />
      </Field>
      <SubmitButton>{t("Schedule", "Planifier")}</SubmitButton>
    </ActionForm>
  );
}

// Supabase Storage on the Free plan takes files up to 50 MB; bigger camera files go through Drive.
const UPLOAD_LIMIT = 50 * 1024 * 1024;

export function FootageDrop({ videoId, driveEmail }: { videoId: string; driveEmail: string | null }) {
  const router = useRouter();
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <DriveFootageForm videoId={videoId} driveEmail={driveEmail} />
      <Uploader
        bucket="footage"
        folder={videoId}
        multiple
        label={t("Or drop small files here", "Ou déposez de petits fichiers ici")}
        hint={t("Up to 50 MB each. Use Google Drive for camera files.", "Jusqu'à 50 Mo chacun. Utilisez Google Drive pour les fichiers de caméra.")}
        maxBytes={UPLOAD_LIMIT}
        tooBig={t("Too big to upload here (over 50 MB). Put it in Google Drive and paste the link above.", "Trop lourd pour être téléversé ici (plus de 50 Mo). Mettez-le dans Google Drive et collez le lien ci-dessus.")}
        onUploaded={async ({ path, file }) => {
          const res = await registerFootage({
            videoId,
            path,
            fileName: file.name,
            size: file.size,
            contentType: file.type,
          });
          if (!res.error) router.refresh();
          return res;
        }}
      />
    </div>
  );
}

function DriveFootageForm({ videoId, driveEmail }: { videoId: string; driveEmail: string | null }) {
  const t = useT();
  if (!driveEmail) {
    return <p className="text-xs text-muted">{t("Google Drive isn't connected yet, so only small uploads work.", "Google Drive n'est pas encore connecté : seuls les petits fichiers peuvent être téléversés.")}</p>;
  }
  return (
    <ActionForm action={addDriveFootage} resetOnSuccess className="flex flex-col gap-2">
      <input type="hidden" name="videoId" value={videoId} />
      <Field
        label={t("Add from Google Drive", "Ajouter depuis Google Drive")}
        hint={t(`Paste a file or folder link. Share it with ${driveEmail} first (Viewer is enough).`, `Collez le lien d'un fichier ou d'un dossier. Partagez-le d'abord avec ${driveEmail} (Lecteur suffit).`)}
      >
        <Input name="link" required placeholder="https://drive.google.com/drive/folders/…" />
      </Field>
      <SubmitButton pendingText={t("Checking Drive…", "Vérification de Drive…")} size="sm" className="self-start">
        {t("Add footage", "Ajouter les images")}
      </SubmitButton>
    </ActionForm>
  );
}

export function DraftUpload({ videoId }: { videoId: string }) {
  const router = useRouter();
  const brand = useBrand();
  const t = useT();
  const [madeBy, setMadeBy] = useState<"claude" | "editor">("claude");
  const [notes, setNotes] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 @min-[40rem]:grid-cols-[160px_1fr]">
        <Field label={t("Made by", "Fait par")}>
          <Select value={madeBy} onChange={(e) => setMadeBy(e.target.value as "claude" | "editor")}>
            <option value="claude">{namesTools(brand) ? "Claude" : t("Edit engine", "Moteur de montage")}</option>
            <option value="editor">{t("Editor", "Monteur")}</option>
          </Select>
        </Field>
        <Field label={t("Notes on this version", "Notes sur cette version")}>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Tightened the intro", "Intro resserrée")} />
        </Field>
      </div>
      <Uploader
        bucket="versions"
        folder={videoId}
        label={t("Upload the draft render", "Téléverser le rendu du brouillon")}
        hint={t("MP4 or MOV", "MP4 ou MOV")}
        onUploaded={async ({ path, file }) => {
          const res = await registerDraftVersion({ videoId, path, fileName: file.name, madeBy, notes });
          if (!res.error && res.data?.versionId) router.push(`/review/${videoId}?v=${res.data.versionId}`);
          return res;
        }}
      />
    </div>
  );
}

export function LaunchEditForm({
  videoId,
  disabledReason,
  prompt,
  type,
}: {
  videoId: string;
  disabledReason?: string;
  prompt?: string;
  // The fonts and colors to start from: the video's own, the client's last, or the brand kit's.
  type: { initial: Typography; brandKit: Typography | null; title: string; clientName: string };
}) {
  const t = useT();
  return (
    <ActionForm action={launchEdit} className="flex flex-col gap-4">
      <input type="hidden" name="videoId" value={videoId} />
      <TypographyPicker {...type} />
      <Field label={prompt ? t("Edit prompt (from the scriptwriter)", "Prompt de montage (du scénariste)") : t("Notes for the edit engine (optional)", "Notes pour le moteur de montage (facultatif)")}>
        <Textarea name="notes" rows={prompt ? 6 : 2} defaultValue={prompt} placeholder={t('"Keep it under 60 seconds", "Open on the product"', "« Moins de 60 secondes », « Ouvrir sur le produit »")} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingText={t("Starting…", "Lancement…")}>
          <Sparkles size={14} aria-hidden /> {t("Launch the edit", "Lancer le montage")}
        </SubmitButton>
        {disabledReason && <span className="text-xs text-muted">{disabledReason}</span>}
      </div>
    </ActionForm>
  );
}

// For videos that already have a script (and footage): skip the agents and go straight to the edit.
export function FastTrackForm({ videoId, script, footageCount, hasStrategy }: { videoId: string; script: string; footageCount: number; hasStrategy: boolean }) {
  const t = useT();
  const box = "h-4 w-4 accent-[var(--accent)]";
  return (
    <ActionForm action={fastTrackScript} className="flex flex-col gap-4">
      <input type="hidden" name="videoId" value={videoId} />
      <Field label={t("Your script", "Votre script")} hint={t("Paste it as it is, or import the file. It won't be rewritten.", "Collez-le tel quel, ou importez le fichier. Il ne sera pas réécrit.")}>
        <ScriptField name="script" rows={10} defaultValue={script} className="font-mono text-[13px]" required />
      </Field>
      <Field label={t("Notes for the edit (optional)", "Notes pour le montage (facultatif)")} hint={t("Anything the engine must know: length, style, what to open on.", "Ce que le moteur doit savoir : durée, style, plan d'ouverture.")}>
        <Textarea name="editPrompt" rows={2} placeholder={t("Episode style like the series, 40 to 50 seconds, English subtitles", "Style épisode comme la série, 40 à 50 secondes, sous-titres en anglais")} />
      </Field>
      <fieldset className="flex flex-col gap-2 text-sm text-ink-2">
        <legend className="mb-1 text-[13px] font-medium text-ink-2">{t("Skip steps", "Sauter des étapes")}</legend>
        <label className="flex items-start gap-2.5">
          <input type="checkbox" name="writePrompt" defaultChecked className={box} />
          <span>
            {t("Let the scriptwriter write the edit prompt from this script", "Laisser le scénariste écrire le prompt de montage à partir de ce script")}
            <span className="block text-xs text-muted">
              {hasStrategy
                ? t("Uses the brand strategy and viral research too.", "Utilise aussi la stratégie de marque et la recherche virale.")
                : t("Keeps your script; adds pacing, captions, motion and music for the engine.", "Garde votre script; ajoute le rythme, les sous-titres, l'animation et la musique pour le moteur.")}
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2.5">
          <input type="checkbox" name="skipApproval" defaultChecked className={box} />
          <span>{t("Skip the client's script approval", "Passer l'approbation du script par le client")}</span>
        </label>
        <label className="flex items-start gap-2.5">
          <input type="checkbox" name="startEdit" defaultChecked={footageCount > 0} className={box} />
          <span>
            {t("Start the edit now", "Lancer le montage maintenant")}
            <span className="block text-xs text-muted">
              {footageCount
                ? t(`${footageCount} footage file${footageCount > 1 ? "s" : ""} ready.`, `${footageCount} fichier${footageCount > 1 ? "s" : ""} d'images prêt${footageCount > 1 ? "s" : ""}.`)
                : t("Add the footage first (upload or Google Drive link under Raw footage).", "Ajoutez d'abord les images (téléversement ou lien Google Drive sous Images brutes).")}
            </span>
          </span>
        </label>
      </fieldset>
      <div>
        <SubmitButton pendingText={t("Working (up to a minute with the scriptwriter)…", "En cours (jusqu'à une minute avec le scénariste)…")}>{t("Use this script", "Utiliser ce script")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// The videographer's last step: the edit starts as soon as this is pressed.
export function FootageCompleteForm({ videoId, completedAt, hasFootage }: { videoId: string; completedAt: string | null; hasFootage: boolean }) {
  const t = useT();
  return (
    <ActionForm action={markFootageComplete} className="flex flex-col gap-2">
      <input type="hidden" name="videoId" value={videoId} />
      <SubmitButton pendingText={t("Starting the edit…", "Lancement du montage…")} variant={completedAt ? "secondary" : "primary"}>
        {completedAt ? t("Footage complete ✓ (press again after adding more)", "Images complètes ✓ (appuyez de nouveau après en avoir ajouté)") : t("All footage is in: start the edit", "Toutes les images sont là : lancer le montage")}
      </SubmitButton>
      <p className="text-xs text-muted">
        {hasFootage ? t("The edit engine starts right away with the scriptwriter's edit prompt.", "Le moteur de montage démarre aussitôt avec le prompt de montage du scénariste.") : t("Upload or link the footage first.", "Téléversez ou liez d'abord les images.")}
      </p>
    </ActionForm>
  );
}

export function DeliverButton({ videoId }: { videoId: string }) {
  const t = useT();
  return (
    <ActionForm action={markDelivered}>
      <input type="hidden" name="videoId" value={videoId} />
      <SubmitButton variant="success" pendingText="…">
        {t("Mark delivered", "Marquer comme livrée")}
      </SubmitButton>
    </ActionForm>
  );
}

type TemplateOption = { id: string; title: string; category: string; summary: string };

// The design templates for one video: the studio's own, by category, and the team's saved
// motion prompts. None chosen: the motion director picks.
export function DesignTemplatesForm({ videoId, templates, saved, chosen }: { videoId: string; templates: TemplateOption[]; saved: TemplateOption[]; chosen: string[] }) {
  const t = useT();
  const categories = [...new Set(templates.map((tpl) => tpl.category))];
  const box = "mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]";
  const option = (tpl: TemplateOption) => (
    <label key={tpl.id} className="flex items-start gap-2.5 rounded-xl border border-line p-3 text-[13px] has-[:checked]:border-accent/60 has-[:checked]:bg-accent-soft">
      <input type="checkbox" name="templates" value={tpl.id} defaultChecked={chosen.includes(tpl.id)} className={box} />
      <span>
        <span className="block font-medium text-ink">{tpl.title}</span>
        <span className="block text-xs text-muted">{tpl.summary}</span>
      </span>
    </label>
  );
  return (
    <ActionForm action={saveDesignTemplates} className="flex flex-col gap-4">
      <input type="hidden" name="videoId" value={videoId} />
      {categories.map((c) => (
        <fieldset key={c} className="flex flex-col gap-2">
          <legend className="kicker mb-1">{c}</legend>
          <div className="grid gap-2 @min-[40rem]:grid-cols-2">{templates.filter((tpl) => tpl.category === c).map(option)}</div>
        </fieldset>
      ))}
      {saved.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="kicker mb-1">{t("Your saved motion prompts", "Vos prompts d'animation enregistrés")}</legend>
          <div className="grid gap-2 @min-[40rem]:grid-cols-2">{saved.map(option)}</div>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton variant="secondary" pendingText={t("Saving…", "Enregistrement…")}>
          {t("Save templates", "Enregistrer les modèles")}
        </SubmitButton>
        <span className="text-xs text-muted">{t("Pick up to 6, or none and the motion director chooses.", "Choisissez-en jusqu'à 6, ou aucun : le directeur motion choisit.")}</span>
      </div>
    </ActionForm>
  );
}

export function DirectMotionForm({ videoId, again, ready }: { videoId: string; again: boolean; ready: boolean }) {
  const t = useT();
  return (
    <ActionForm action={directMotion} className="flex flex-col gap-2">
      <input type="hidden" name="videoId" value={videoId} />
      <div>
        <SubmitButton pendingText={t("The motion director is designing (about a minute)…", "Le directeur motion travaille (environ une minute)…")}>
          <Sparkles size={14} aria-hidden /> {again ? t("Design the motion again", "Concevoir de nouveau le motion design") : t("Design the motion", "Concevoir le motion design")}
        </SubmitButton>
      </div>
      {!ready && <p className="text-xs text-muted">{t("Write the script first: the motion director designs from it.", "Écrivez d'abord le script : le directeur motion part de celui-ci.")}</p>}
    </ActionForm>
  );
}
