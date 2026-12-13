"use server";

import { refresh, updateTag } from "next/cache";
import { getViewer, requireRole } from "@/lib/auth";
import { getT } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n";
import { BrandRecord } from "@/lib/brand";
import { WALLPAPERS } from "@/lib/wallpapers";
import { OPTIONAL_APPS } from "@/lib/apps";
import { passwordProblem } from "@/lib/passwords";
import { createPlatformClient } from "@/lib/supabase/admin";
import { copyStarterLibraries, starterText } from "@/lib/agency-starter";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import type { Json } from "@/lib/database.types";

// An agency's own brand (Settings > Branding, for its studio manager) and the agencies
// themselves (Settings > Agencies, for the platform's owner). The agencies table belongs to no
// agency, so these use the platform's client, each time on one agency by its id.

const FILES = { mark: "mark", horizontal: "horizontal", horizontalDark: "horizontalDark", icon: "icon" } as const;
type FileKind = keyof typeof FILES;
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };
const BUCKET = "agency";
const publicUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
// The path of one of our own stored files, from its address.
const storedPath = (url: unknown) => {
  const prefix = publicUrl("");
  return typeof url === "string" && url.startsWith(prefix) ? url.slice(prefix.length) : null;
};

type Stored = { logos?: Record<string, string | null>; icon?: string | null; appleIcon?: string | null } & Record<string, unknown>;

export async function saveBranding(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const db = createPlatformClient();
  const { data: agency } = await db.from("agencies").select("id, brand").eq("id", viewer.agencyId).maybeSingle();
  if (!agency) return fail(t("Couldn't find your studio.", "Votre studio est introuvable."));
  const current = (agency.brand ?? {}) as Stored;

  const product = text(formData, "product").slice(0, 60);
  const studio = text(formData, "studio").slice(0, 60);
  const short = text(formData, "short").slice(0, 60);
  const first = text(formData, "wordmarkFirst").slice(0, 24).toUpperCase();
  const second = text(formData, "wordmarkSecond").slice(0, 12).toUpperCase();
  const accent = text(formData, "accent").toLowerCase();
  const wallpaper = text(formData, "wallpaper");
  if (!product || !studio || !short) return fail(t("Give the app's name, the studio's name and its short name.", "Indiquez le nom de l'app, le nom du studio et son nom court."));
  if (!first) return fail(t("Give the name shown in the menu bar.", "Indiquez le nom affiché dans la barre des menus."));
  if (!/^#[0-9a-f]{6}$/.test(accent)) return fail(t("Pick an accent colour.", "Choisissez une couleur d'accent."));
  if (!WALLPAPERS.some((w) => w.id === wallpaper && w.image)) return fail(t("Pick a wallpaper.", "Choisissez un fond d'écran."));
  // The look, and the apps left unticked (only the ones a studio may turn off).
  const chosen = text(formData, "look");
  const look = chosen === "simple" || chosen === "glass" ? chosen : "classic";
  const shown = formData.getAll("app").map(String);
  const hiddenApps = OPTIONAL_APPS.filter((id) => !shown.includes(id));
  // A videographer and booked shoots, or a studio that films itself.
  const crew = formData.get("crew") === "on";

  // New files first; what they replace is removed once the record is saved. A file that is
  // taken away leaves nothing in the record, so the studio falls back to what it started with.
  const logos: Record<string, string | null> = { ...(current.logos ?? {}) };
  let icon = current.icon ?? undefined;
  const uploaded: string[] = [];
  const replaced: string[] = [];
  const set = (kind: FileKind, value: string | undefined) => {
    const old = storedPath(kind === "icon" ? icon : logos[kind]);
    if (old) replaced.push(old);
    if (kind === "icon") icon = value;
    else if (value) logos[kind] = value;
    else delete logos[kind];
  };
  for (const kind of Object.keys(FILES) as FileKind[]) {
    const file = formData.get(kind);
    if (file instanceof File && file.size) {
      const ext = TYPES[file.type];
      if (!ext) return fail(t("Logos must be PNG, JPG, WebP or SVG files.", "Les logos doivent être des fichiers PNG, JPG, WebP ou SVG."));
      if (file.size > 1024 * 1024) return fail(t("A logo file is over 1 MB. Export a smaller one and try again.", "Un logo dépasse 1 Mo. Exportez-en un plus léger et réessayez."));
      const path = `${agency.id}/${kind}-${crypto.randomUUID()}.${ext}`;
      const { error } = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (error) {
        if (uploaded.length) await db.storage.from(BUCKET).remove(uploaded);
        return fail(t("Couldn't upload a logo. Try again.", "Impossible de téléverser un logo. Réessayez."));
      }
      uploaded.push(path);
      set(kind, publicUrl(path));
    } else if (text(formData, `${kind}Remove`) === "1") {
      set(kind, undefined);
    }
  }

  const next: Stored = { ...current, product, studio, short, wordmark: [first, second], accent, wallpaper, logos, look, hiddenApps, crew };
  delete next.icon;
  delete next.appleIcon;
  if (icon) Object.assign(next, { icon, appleIcon: icon });
  if (!BrandRecord.safeParse(next).success) {
    if (uploaded.length) await db.storage.from(BUCKET).remove(uploaded);
    return fail(t("Something in these settings isn't valid. Check the names and try again.", "Un réglage n'est pas valide. Vérifiez les noms et réessayez."));
  }
  const { error } = await db.from("agencies").update({ brand: next as unknown as Json }).eq("id", agency.id);
  if (error) {
    if (uploaded.length) await db.storage.from(BUCKET).remove(uploaded);
    return fail(t("Couldn't save the branding.", "Impossible d'enregistrer l'image de marque."));
  }
  if (replaced.length) await db.storage.from(BUCKET).remove(replaced);
  updateTag("brand");
  refresh();
  return done(t("Saved. Everyone sees it the next time a page loads.", "Enregistré. Tout le monde le verra au prochain chargement de page."));
}

// Back to the names and colours the studio started with.
export async function resetBranding(): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const db = createPlatformClient();
  const { data: agency } = await db.from("agencies").select("id, brand").eq("id", viewer.agencyId).maybeSingle();
  if (!agency) return fail(t("Couldn't find your studio.", "Votre studio est introuvable."));
  const current = (agency.brand ?? {}) as Stored;
  const files = [...Object.values(current.logos ?? {}), current.icon].map(storedPath).filter((p): p is string => !!p);
  const { error } = await db.from("agencies").update({ brand: {} }).eq("id", agency.id);
  if (error) return fail(t("Couldn't reset the branding.", "Impossible de réinitialiser l'image de marque."));
  if (files.length) await db.storage.from(BUCKET).remove(files);
  updateTag("brand");
  refresh();
  return done(t("Back to the starting look.", "Retour à l'apparence de départ."));
}

// ---------------------------------------------------------------- the platform's owner

async function requirePlatform() {
  const viewer = await getViewer();
  if (!viewer.platformAdmin) throw new Error("Not allowed.");
  return viewer;
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;

// "3 vidéos de référence et 2 prompts d'animation" (starterText, in French).
const starterFr = ({ videos, prompts }: { videos: number; prompts: number }) =>
  [videos && `${videos} ${videos <= 1 ? "vidéo de référence" : "vidéos de référence"}`, prompts && `${prompts} ${prompts <= 1 ? "prompt d'animation" : "prompts d'animation"}`].filter(Boolean).join(" et ");
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

// "https://Studio.Example.com/login" and "studio.example.com:3000" are both studio.example.com.
function readDomains(raw: string, t: T): string[] | string {
  const list = raw
    .split(/[\s,]+/)
    .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, ""))
    .filter(Boolean);
  const bad = list.find((d) => !HOST.test(d));
  if (bad) return t(`"${bad}" isn't a web address. Write it like studio.example.com.`, `« ${bad} » n'est pas une adresse web. Écrivez-la comme studio.example.com.`);
  return [...new Set(list)].slice(0, 10);
}

async function domainsTaken(domains: string[], t: T, exceptId?: string) {
  if (!domains.length) return null;
  const { data } = await createPlatformClient().from("agencies").select("id, name, domains").overlaps("domains", domains);
  const other = (data ?? []).find((a) => a.id !== exceptId);
  const domain = other?.domains.find((d) => domains.includes(d));
  return other ? t(`${domain} already belongs to ${other.name}.`, `${domain} appartient déjà à ${other.name}.`) : null;
}

export async function createAgency(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requirePlatform();
  const t = await getT();
  const name = text(formData, "name").slice(0, 60);
  const slug = text(formData, "slug").toLowerCase();
  const domains = readDomains(text(formData, "domains"), t);
  const email = text(formData, "email").toLowerCase();
  const fullName = optionalText(formData, "fullName");
  const password = formData.get("password");
  if (!name) return fail(t("Give the agency a name.", "Donnez un nom à l'agence."));
  if (!SLUG.test(slug)) return fail(t("The short name is 2 to 40 lower-case letters, digits or dashes, like north-studio.", "Le nom court compte de 2 à 40 minuscules, chiffres ou tirets, comme north-studio."));
  if (typeof domains === "string") return fail(domains);
  if (!domains.length) return fail(t("Give the address its people will use: an account only opens at its own agency's address.", "Indiquez l'adresse que ses personnes utiliseront : un compte ne s'ouvre qu'à l'adresse de son agence."));
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail(t("Enter the first studio manager's email.", "Entrez le courriel du premier gestionnaire du studio."));
  const weak = passwordProblem(password, t.lang);
  if (weak) return fail(weak);
  const taken = await domainsTaken(domains, t);
  if (taken) return fail(taken);

  const db = createPlatformClient();
  const { data: agency, error } = await db.from("agencies").insert({ name, slug, domains }).select("id").single();
  if (error || !agency) return fail(error?.code === "23505" ? t("Another agency already has that short name.", "Une autre agence a déjà ce nom court.") : t("Couldn't create the agency.", "Impossible de créer l'agence."));
  // Its first studio manager, who then adds everyone else from Team.
  const { data: created, error: userError } = await db.auth.admin.createUser({
    email,
    password: password as string,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : undefined,
  });
  const profile = created?.user ? await db.from("profiles").insert({ id: created.user.id, email, full_name: fullName, role: "admin", agency_id: agency.id }) : null;
  if (userError || !created?.user || profile?.error) {
    if (created?.user) await db.auth.admin.deleteUser(created.user.id);
    await db.from("studio_settings").delete().eq("agency_id", agency.id);
    await db.from("agencies").delete().eq("id", agency.id);
    return fail(userError?.code === "email_exists" ? t("Someone with that email already has an account.", "Quelqu'un a déjà un compte avec ce courriel.") : t("Couldn't create the first studio manager, so the agency wasn't created.", "Impossible de créer le premier gestionnaire du studio : l'agence n'a pas été créée."));
  }
  // Its Library and Motion prompts start with the starter set and a copy of the first agency's.
  // Never a reason to fail: the agency exists, and the copy can be made again from this page.
  const starter = await copyStarterLibraries(agency.id).catch(() => ({ videos: 0, prompts: 0 }));
  const with_ = starterText(starter);
  updateTag("brand");
  refresh();
  return done(
    t(
      `${name} is ready at ${domains[0]}${with_ ? `, with ${with_} to start from` : ""}. ${fullName ?? email} signs in there with the password you set; share it with them privately.`,
      `${name} est prête à ${domains[0]}${starter.videos || starter.prompts ? `, avec ${starterFr(starter)} pour commencer` : ""}. ${fullName ?? email} s'y connecte avec le mot de passe choisi; transmettez-le en privé.`,
    ),
  );
}

// The starter set and the first agency's reference videos and motion prompts, copied to an
// agency that doesn't have them yet (one made before the copy existed, or to bring it what was
// added since). For the first agency it adds the starter set.
export async function copyStarterLibrary(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requirePlatform();
  const t = await getT();
  const id = text(formData, "agencyId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(t("Unknown agency.", "Agence inconnue."));
  const { data: agency } = await createPlatformClient().from("agencies").select("name").eq("id", id).maybeSingle();
  if (!agency) return fail(t("Unknown agency.", "Agence inconnue."));
  let copied: { videos: number; prompts: number };
  try {
    copied = await copyStarterLibraries(id);
  } catch {
    return fail(t("Couldn't copy the library.", "Impossible de copier la bibliothèque."));
  }
  const what = starterText(copied);
  return done(what ? t(`Added ${what} to ${agency.name}.`, `${starterFr(copied)} ajoutés à ${agency.name}.`) : t(`${agency.name} already has everything.`, `${agency.name} a déjà tout.`));
}

const SOUND_SETS = ["studio", "freepd", "mixkit", "incompetech"];

// What the engine does for an agency: how many edits at once, and which built-in sound sets.
export async function saveAgencyEngine(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requirePlatform();
  const t = await getT();
  const id = text(formData, "agencyId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(t("Unknown agency.", "Agence inconnue."));
  const edits = Math.trunc(Number(text(formData, "maxRunningEdits")));
  if (!Number.isFinite(edits) || edits < 1 || edits > 8) return fail(t("Edits at once: a number from 1 to 8.", "Montages simultanés : un nombre de 1 à 8."));
  const sets = formData.getAll("soundSets").map(String).filter((s) => SOUND_SETS.includes(s));
  const { error } = await createPlatformClient().from("agencies").update({ max_running_edits: edits, sound_sets: sets }).eq("id", id);
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  return done(t("Saved. It applies to the next edit.", "Enregistré. S'applique au prochain montage."));
}

export async function saveAgencyDomains(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requirePlatform();
  const t = await getT();
  const id = text(formData, "agencyId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(t("Unknown agency.", "Agence inconnue."));
  const domains = readDomains(text(formData, "domains"), t);
  if (typeof domains === "string") return fail(domains);
  const db = createPlatformClient();
  const { data: agency } = await db.from("agencies").select("slug").eq("id", id).maybeSingle();
  if (!agency) return fail(t("Unknown agency.", "Agence inconnue."));
  // The first agency answers at every address no other agency claims, so it may have none.
  if (!domains.length && agency.slug !== "magik") return fail(t("Keep at least one address, or its people can't sign in.", "Gardez au moins une adresse, sinon ses personnes ne pourront pas se connecter."));
  const taken = await domainsTaken(domains, t, id);
  if (taken) return fail(taken);
  const { error } = await db.from("agencies").update({ domains }).eq("id", id);
  if (error) return fail(t("Couldn't save the addresses.", "Impossible d'enregistrer les adresses."));
  updateTag("brand");
  refresh();
  return done(t("Saved.", "Enregistré."));
}
