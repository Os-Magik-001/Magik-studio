"use client";

import { useRouter } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select, Textarea } from "@/components/ui";
import { Field } from "@/components/field";
import { Uploader } from "@/components/uploader";
import { ASPECTS, FORMAT_LABEL } from "@/lib/workflow";
import {
  createVideo,
  saveBrandKit,
  setBrandLogo,
  setClientEditor,
  updateClientSettings,
} from "@/app/actions/studio";
import { useT } from "@/components/i18n";

type Person = { id: string; name: string };

export function NewVideoForm({
  clientId,
  editors,
  videographers,
}: {
  clientId: string;
  editors: Person[];
  videographers: Person[];
}) {
  const t = useT();
  return (
    <ActionForm action={createVideo} className="grid gap-4 @min-[40rem]:grid-cols-2">
      <input type="hidden" name="clientId" value={clientId} />
      <Field label={t("Title", "Titre")} className="@min-[40rem]:col-span-2">
        <Input name="title" required placeholder={t("Fall menu launch", "Lancement du menu d'automne")} />
      </Field>
      <Field label={t("Format", "Format")}>
        <Select name="format" defaultValue="social_short">
          {Object.entries(FORMAT_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {t(l)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("Aspect ratio", "Format d'image")}>
        <Select name="aspect" defaultValue="9:16">
          {ASPECTS.map((a) => (
            <option key={a} value={a}>
              {a === "9:16" ? t("9:16 vertical", "9:16 vertical") : a === "1:1" ? t("1:1 square", "1:1 carré") : t("16:9 wide", "16:9 horizontal")}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t("Editor", "Monteur")}>
        <Select name="editorId" defaultValue="">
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
          <Select name="videographerId" defaultValue="">
            <option value="">{t("Unassigned", "Non assigné")}</option>
            {videographers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Field label={t("Due date", "Échéance")}>
        <Input name="dueOn" type="date" />
      </Field>
      <Field
        label={t("Client brief", "Brief du client")}
        hint={t("What the client wants. The script is written from this.", "Ce que veut le client. Le script est écrit à partir de ceci.")}
        className="@min-[40rem]:col-span-2"
      >
        <Textarea name="brief" rows={4} placeholder={t("Goal, audience, key message, must-have shots, call to action…", "Objectif, public, message clé, plans essentiels, appel à l'action…")} />
      </Field>
      <div className="@min-[40rem]:col-span-2">
        <SubmitButton pendingText={t("Creating…", "Création…")}>{t("Create video", "Créer la vidéo")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// Their logo, dropped here: it goes on every video, and answers the client who asked for one.
export function LogoUpload({ clientId, label }: { clientId: string; label: string }) {
  const router = useRouter();
  const t = useT();
  return (
    <Uploader
      bucket="brand"
      folder={clientId}
      accept="image/png,image/jpeg,image/svg+xml,image/webp"
      label={label}
      hint={t("PNG, SVG, JPG or WebP", "PNG, SVG, JPG ou WebP")}
      onUploaded={async ({ path }) => {
        const res = await setBrandLogo({ clientId, path });
        if (!res.error) router.refresh();
        return res;
      }}
    />
  );
}

export function BrandKitForm({
  clientId,
  logoUrl,
  kit,
}: {
  clientId: string;
  logoUrl?: string;
  kit: { colors: string; fonts: string; musicMood: string; styleRules: string; editStyle: string; graphics: string };
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-4">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={logoUrl} alt={t("Client logo", "Logo du client")} className="h-16 w-16 rounded-xl border border-line object-contain p-1" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-line-strong text-xs text-muted">
            {t("No logo", "Aucun logo")}
          </div>
        )}
        <div className="min-w-60 flex-1">
          <LogoUpload clientId={clientId} label={logoUrl ? t("Replace logo", "Remplacer le logo") : t("Upload logo", "Téléverser le logo")} />
        </div>
      </div>
      <ActionForm action={saveBrandKit} className="grid gap-4 @min-[40rem]:grid-cols-2">
        <input type="hidden" name="clientId" value={clientId} />
        <Field label={t("Colors", "Couleurs")} hint={t("Comma-separated, e.g. #1E1D1B, #F2C14E", "Séparées par des virgules, ex. #1E1D1B, #F2C14E")}>
          <Input name="colors" defaultValue={kit.colors} />
        </Field>
        <Field label={t("Fonts", "Polices")} hint={t("Comma-separated", "Séparées par des virgules")}>
          <Input name="fonts" defaultValue={kit.fonts} />
        </Field>
        <Field
          label={t("Editing style", "Style de montage")}
          hint={t("Clean: cuts and subtitles only. Dynamic: 3D intros, motion graphics, stickers and sound effects.", "Épuré : coupes et sous-titres seulement. Dynamique : intros 3D, animations, autocollants et effets sonores.")}
          className="@min-[40rem]:col-span-2"
        >
          <Select name="editStyle" defaultValue={kit.editStyle}>
            <option value="dynamic">{t("Dynamic: motion graphics and effects", "Dynamique : animations et effets")}</option>
            <option value="clean">{t("Clean: cuts and subtitles only", "Épuré : coupes et sous-titres seulement")}</option>
          </Select>
        </Field>
        <Field
          label={t("Graphics", "Graphiques")}
          hint={t("Designed: graphics made for each video (slower, costs more per edit). One video can also pick design templates.", "Conçus : des graphiques faits pour chaque vidéo (plus lent, coûte plus par montage). Une vidéo peut aussi choisir des modèles de design.")}
          className="@min-[40rem]:col-span-2"
        >
          <Select name="graphics" defaultValue={kit.graphics}>
            <option value="templates">{t("The engine's motion templates", "Les modèles d'animation du moteur")}</option>
            <option value="designed">{t("Designed for each video by the motion director", "Conçus pour chaque vidéo par le directeur motion")}</option>
          </Select>
        </Field>
        <Field label={t("Music mood", "Ambiance musicale")} className="@min-[40rem]:col-span-2">
          <Input name="musicMood" defaultValue={kit.musicMood} placeholder={t("Warm acoustic, upbeat, no vocals", "Acoustique chaleureux, entraînant, sans voix")} />
        </Field>
        <Field label={t("Style rules", "Règles de style")} className="@min-[40rem]:col-span-2">
          <Textarea
            name="styleRules"
            rows={5}
            defaultValue={kit.styleRules}
            placeholder={t(
              "Open on the product. Captions always on, bottom third. No jump cuts on faces. Logo end card for 2 seconds.",
              "Ouvrir sur le produit. Sous-titres toujours affichés, dans le tiers inférieur. Pas de coupes sèches sur les visages. Logo en fin de vidéo pendant 2 secondes.",
            )}
          />
        </Field>
        <div className="@min-[40rem]:col-span-2">
          <SubmitButton>{t("Save brand kit", "Enregistrer l'identité de marque")}</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}

export function ClientSettingsForm({
  clientId,
  name,
  revisionLimit,
}: {
  clientId: string;
  name: string;
  revisionLimit: number;
}) {
  const t = useT();
  return (
    <ActionForm action={updateClientSettings} className="flex flex-col gap-4">
      <input type="hidden" name="clientId" value={clientId} />
      <Field label={t("Name", "Nom")}>
        <Input name="name" defaultValue={name} required />
      </Field>
      <Field label={t("Included revision rounds", "Tours de révision inclus")} hint={t("Requests beyond this are flagged as extra, billable work.", "Les demandes au-delà sont signalées comme travail supplémentaire facturable.")}>
        <Input name="revisionLimit" type="number" min={0} max={20} defaultValue={revisionLimit} required />
      </Field>
      <SubmitButton variant="secondary">{t("Save", "Enregistrer")}</SubmitButton>
    </ActionForm>
  );
}

export function EditorToggle({ clientId, userId, assigned }: { clientId: string; userId: string; assigned: boolean }) {
  const t = useT();
  return (
    <ActionForm action={setClientEditor}>
      <input type="hidden" name="clientId" value={clientId} />
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="assign" value={assigned ? "0" : "1"} />
      <SubmitButton size="sm" variant={assigned ? "secondary" : "ghost"} pendingText="…">
        {assigned ? t("Assigned", "Assigné") : t("Assign", "Assigner")}
      </SubmitButton>
    </ActionForm>
  );
}
