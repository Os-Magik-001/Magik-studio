"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { schedulePush } from "@/lib/google-calendar";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { visibleVideo } from "@/lib/access";
import { closeLogoRequest } from "@/lib/logo";
import { notify } from "@/lib/notify";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { ASPECTS, FORMAT_LABEL, type VideoFormat } from "@/lib/workflow";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { passwordProblem } from "@/lib/passwords";
import type { Role } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l, type T } from "@/lib/i18n";
import { sameName } from "@/lib/delete-words";
import { cardLeft } from "@/lib/pay/cards";
import { stopPaying } from "@/lib/pay/charges";
import { removeClient, removeVideo } from "@/lib/remove";
import { askPicture, fetchClientPicture } from "@/lib/client-pictures";
import { instagramHandle } from "@/lib/inspiration/links";

const list = (v: string) =>
  v
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

// ---------------------------------------------------------------- clients

const notAnAccount = (t: T) => fail(t("That isn't an Instagram account. Type it like @name.", "Ce n'est pas un compte Instagram. Écrivez-le comme @nom."));

export async function createClientAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const name = text(formData, "name");
  if (!name) return fail(t("Give the client a name.", "Donnez un nom au client."));
  const typed = text(formData, "instagram");
  const handle = instagramHandle(typed);
  if (typed && !handle) return notAnAccount(t);

  // Written with the server's key after the role check, as onboarding does: since the agency walls,
  // the clients read policy looks the row up again (private.can_access_client), which can't see a
  // row inserted by the same statement, so a signed-in insert ... returning was always refused.
  const admin = await agencyDb();
  const { data, error } = await admin.from("clients").insert({ name: name.slice(0, 120), instagram: handle }).select("id").single();
  if (error) return fail(t("Couldn't create the client.", "Impossible de créer le client."));
  await admin.from("brand_kits").insert({ client_id: data.id });
  if (handle && (await askPicture(admin, data.id, handle))) after(() => fetchClientPicture(viewer.agencyId, data.id, handle));
  redirect(`/clients/${data.id}`);
}

// The client's Instagram: its profile picture becomes the client's. Saved again unchanged, the
// picture is fetched again. Empty: no Instagram, no picture.
export async function saveClientInstagram(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const typed = text(formData, "instagram");
  const handle = instagramHandle(typed);
  if (typed && !handle) return notAnAccount(t);
  const admin = await agencyDb();
  const { data, error } = await admin.from("clients").update({ instagram: handle }).eq("id", clientId).select("id").maybeSingle();
  if (error || !data) return fail(t("Couldn't save the client.", "Impossible d'enregistrer le client."));
  if ((await askPicture(admin, data.id, handle, true)) && handle) await fetchClientPicture(viewer.agencyId, data.id, handle);
  refresh();
  return done();
}

export async function updateClientSettings(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const name = text(formData, "name");
  const revisionLimit = Number(text(formData, "revisionLimit"));
  if (!name) return fail(t("The client needs a name.", "Le client doit avoir un nom."));
  if (!Number.isInteger(revisionLimit) || revisionLimit < 0 || revisionLimit > 20) {
    return fail(t("Revision rounds must be a whole number from 0 to 20.", "Les tours de révision doivent être un nombre entier de 0 à 20."));
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ name, revision_limit: revisionLimit })
    .eq("id", clientId);
  if (error) return fail(t("Couldn't save the client.", "Impossible d'enregistrer le client."));
  refresh();
  return done(t("Saved.", "Enregistré."));
}

// A client gone for good, with everything in their folder and their people's sign-ins. The name
// has to be typed, like a person's email in Team.
export async function deleteClient(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return fail(t("Client not found.", "Client introuvable."));
  const admin = await agencyDb();
  const { data: client } = await admin.from("clients").select("id, name").eq("id", clientId).maybeSingle();
  if (!client) return { ...fail(t("This client is already gone. Reload the page.", "Ce client n'existe plus. Rechargez la page.")), data: { missing: "1" } };
  if (!sameName(text(formData, "confirm"), client.name)) return fail(t("That isn't the client's name. Type it as shown.", "Ce n'est pas le nom du client. Tapez-le comme affiché."));
  // Nobody may be paying one of their invoices meanwhile.
  if (!(await stopPaying(viewer.agencyId, { client: client.id }))) return fail(t("A payment from this client is under way. Try again in a few minutes.", "Un paiement de ce client est en cours. Réessayez dans quelques minutes."));
  const takeCard = await cardLeft(viewer.agencyId, client.id);
  const result = await removeClient(admin, client.id);
  if ("stuck" in result) {
    return fail(
      result.stuck === "person"
        ? t("Couldn't remove their sign-in, so the client is still here. Try again.", "Impossible de retirer leur accès : le client est toujours là. Réessayez.")
        : result.stuck === "sold"
          ? t("Another studio still has invoices or a contract for this client. Ask it to take the client back.", "Un autre studio a encore des factures ou un contrat pour ce client. Demandez-lui de le reprendre.")
          : t("Couldn't delete the client. Try again.", "Impossible de supprimer le client. Réessayez."),
    );
  }
  await takeCard?.();
  schedulePush(viewer.agencyId);
  return done(undefined, { gone: result.gone.join(",") });
}

export async function setClientEditor(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const userId = text(formData, "userId");
  const assign = text(formData, "assign") === "1";
  const supabase = await createClient();
  const { error } = assign
    ? await supabase.from("client_team").upsert({ client_id: clientId, user_id: userId })
    : await supabase.from("client_team").delete().eq("client_id", clientId).eq("user_id", userId);
  if (error) return fail(t("Couldn't update the client team.", "Impossible de mettre à jour l'équipe du client."));
  refresh();
  return done();
}

export async function saveBrandKit(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin", "editor");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const supabase = await createClient();
  const colors = list(text(formData, "colors"));
  const fonts = list(text(formData, "fonts"));
  // New brand colors or fonts take over from the look saved for the videos.
  const { data: before } = await supabase.from("brand_kits").select("colors, fonts").eq("client_id", clientId).maybeSingle();
  const moved = !!before && (before.colors.join() !== colors.join() || before.fonts.join() !== fonts.join());
  const { error } = await supabase.from("brand_kits").upsert({
    client_id: clientId,
    colors,
    fonts,
    ...(moved ? { typography: null } : {}),
    music_mood: optionalText(formData, "musicMood"),
    style_rules: optionalText(formData, "styleRules"),
    edit_style: text(formData, "editStyle") === "clean" ? "clean" : "dynamic",
    graphics: text(formData, "graphics") === "designed" ? "designed" : "templates",
    ...(text(formData, "logoPath") ? { logo_path: text(formData, "logoPath") } : {}),
  });
  if (error) return fail(t("Couldn't save the brand kit.", "Impossible d'enregistrer l'identité de marque."));
  refresh();
  return done(t("Brand kit saved. It's followed on every script and edit.", "Identité de marque enregistrée. Elle est suivie dans chaque script et montage."));
}

export async function setBrandLogo(input: { clientId: string; path: string }): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  if (!input.path.startsWith(`${input.clientId}/`)) return fail(t("Upload didn't match this client.", "Le fichier téléversé ne correspond pas à ce client."));
  const supabase = await createClient();
  const { data: kit } = await supabase
    .from("brand_kits")
    .select("logo_path")
    .eq("client_id", input.clientId)
    .maybeSingle();
  const { error } = await supabase
    .from("brand_kits")
    .upsert({ client_id: input.clientId, logo_path: input.path, logo_source: "uploaded", logo_spec: null });
  if (error) return fail(t("Couldn't save the logo.", "Impossible d'enregistrer le logo."));
  await closeLogoRequest(input.clientId, viewer.id);
  if (kit?.logo_path && kit.logo_path !== input.path) {
    await (await agencyDb()).storage.from("brand").remove([kit.logo_path]);
  }
  refresh();
  return done();
}

// ---------------------------------------------------------------- team

const ROLES: Role[] = ["admin", "editor", "videographer", "client", "seller", "support"];

export async function addTeamMember(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const email = text(formData, "email").toLowerCase();
  const fullName = optionalText(formData, "fullName");
  const role = text(formData, "role") as Role;
  const clientId = optionalText(formData, "clientId");
  const password = formData.get("password");

  if (!/^\S+@\S+\.\S+$/.test(email)) return fail(t("Enter a valid email address.", "Entrez une adresse courriel valide."));
  if (!ROLES.includes(role)) return fail(t("Pick a role.", "Choisissez un rôle."));
  if (role === "client" && !clientId) return fail(t("Pick which client this person belongs to.", "Choisissez le client de cette personne."));
  const weak = passwordProblem(password, t.lang);
  if (weak) return fail(weak);

  const admin = await agencyDb();
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password: password as string,
    email_confirm: true,
    user_metadata: fullName ? { full_name: fullName } : undefined,
  });
  if (error || !created.user) {
    return fail(
      error?.code === "email_exists"
        ? t("Someone with that email already has an account.", "Quelqu'un a déjà un compte avec ce courriel.")
        : error?.code === "weak_password"
          ? t("That password is too weak. Pick a longer one.", "Ce mot de passe est trop faible. Choisissez-en un plus long.")
          : t("Couldn't create the account.", "Impossible de créer le compte."),
    );
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    email,
    full_name: fullName,
    role,
    client_id: role === "client" ? clientId : null,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return fail(t("Couldn't save the profile.", "Impossible d'enregistrer le profil."));
  }
  refresh();
  return done(
    t(
      `${fullName ?? email} can now sign in with ${email} and the password you set. Share it with them privately.`,
      `${fullName ?? email} peut maintenant se connecter avec ${email} et le mot de passe choisi. Transmettez-le-lui en privé.`,
    ),
  );
}

// Only the studio manager resets passwords; the person can change it on their Account page.
export async function resetMemberPassword(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const userId = text(formData, "userId");
  const password = formData.get("password");
  const weak = passwordProblem(password, t.lang);
  if (weak) return fail(weak);

  const admin = await agencyDb();
  const { data: profile } = await admin.from("profiles").select("email").eq("id", userId).maybeSingle();
  if (!profile) return fail(t("Unknown person.", "Personne introuvable."));
  const { error } = await admin.auth.admin.updateUserById(userId, { password: password as string });
  if (error) return fail(error.code === "weak_password" ? t("That password is too weak.", "Ce mot de passe est trop faible.") : t("Couldn't reset the password.", "Impossible de réinitialiser le mot de passe."));
  return done(t(`New password set for ${profile.email}. Share it with them privately.`, `Nouveau mot de passe défini pour ${profile.email}. Transmettez-le-lui en privé.`));
}

// Pausing keeps the account and everything it made, but its person can't sign in or use
// Magik OS until it's resumed (the profile is flagged, and the auth user banned).
export async function setMemberPaused(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const userId = text(formData, "userId");
  const pause = text(formData, "pause") === "1";
  if (userId === viewer.id) return fail(t("You can't pause your own account.", "Vous ne pouvez pas mettre votre propre compte en pause."));
  const admin = await agencyDb();
  const { data: profile } = await admin.from("profiles").select("email, full_name, role").eq("id", userId).maybeSingle();
  if (!profile) return fail(t("Unknown person.", "Personne introuvable."));
  if (pause && profile.role === "admin") {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin").is("paused_at", null);
    if ((count ?? 0) <= 1) return fail(t("Keep at least one studio manager active.", "Gardez au moins un gestionnaire du studio actif."));
  }
  const { error: banError } = await admin.auth.admin.updateUserById(userId, { ban_duration: pause ? "876000h" : "none" });
  const failed = pause ? t("Couldn't pause the account.", "Impossible de mettre le compte en pause.") : t("Couldn't resume the account.", "Impossible de réactiver le compte.");
  if (banError) return fail(failed);
  const { error } = await admin.from("profiles").update({ paused_at: pause ? new Date().toISOString() : null }).eq("id", userId);
  if (error) return fail(failed);
  refresh();
  const who = profile.full_name ?? profile.email;
  return done(
    pause
      ? t(`${who} is paused: they can't sign in until you resume them.`, `${who} est en pause : connexion impossible jusqu'à la réactivation.`)
      : t(`${who} can sign in again.`, `${who} peut de nouveau se connecter.`),
  );
}

// Deleting removes the person's sign-in and profile for good. What they made stays: videos and
// files lose their author, their comments stay on the videos without a name.
export async function deleteMember(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const userId = text(formData, "userId");
  if (userId === viewer.id) return fail(t("You can't delete your own account.", "Vous ne pouvez pas supprimer votre propre compte."));
  const admin = await agencyDb();
  const { data: profile } = await admin.from("profiles").select("email, full_name, role").eq("id", userId).maybeSingle();
  if (!profile) return fail(t("Unknown person.", "Personne introuvable."));
  if (text(formData, "confirm").toLowerCase() !== profile.email.toLowerCase()) return fail(t("Type their email to confirm.", "Tapez son courriel pour confirmer."));
  if (profile.role === "admin") {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin");
    if ((count ?? 0) <= 1) return fail(t("Keep at least one studio manager.", "Gardez au moins un gestionnaire du studio."));
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return fail(t("Couldn't delete the account.", "Impossible de supprimer le compte."));
  refresh();
  return done(t(`${profile.full_name ?? profile.email}'s account is deleted.`, `Le compte de ${profile.full_name ?? profile.email} est supprimé.`));
}

// A client's people use Magik OS once onboarded. For a client that started before onboarding
// existed: open their setup assistant, or mark them onboarded straight away.
export async function setClientAccess(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const mode = text(formData, "mode");
  if (!/^[0-9a-f-]{36}$/i.test(clientId) || !["setup", "done"].includes(mode)) return fail(t("Pick what to do.", "Choisissez quoi faire."));
  const admin = await agencyDb();
  const { data: row } = await admin.from("onboardings").select("client_id, completed_at").eq("client_id", clientId).maybeSingle();
  const now = new Date().toISOString();
  const { error } =
    mode === "done"
      ? row
        ? await admin.from("onboardings").update({ completed_at: row.completed_at ?? now }).eq("client_id", clientId)
        : await admin.from("onboardings").insert({ client_id: clientId, completed_at: now })
      : row
        ? { error: null }
        : await admin.from("onboardings").insert({ client_id: clientId });
  if (error) return fail(t("Couldn't save.", "Impossible d'enregistrer."));
  refresh();
  const { product } = await getBrand();
  return done(
    mode === "done"
      ? t(`Onboarded: their people can use ${product}.`, `Accueilli : son équipe peut utiliser ${product}.`)
      : t("Their setup is open: they'll go through it when they sign in.", "Sa configuration est ouverte : l'équipe la suivra à sa connexion."),
  );
}

// ---------------------------------------------------------------- videos

export async function createVideo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const title = text(formData, "title");
  const format = text(formData, "format") as VideoFormat;
  const aspect = text(formData, "aspect");
  if (!title) return fail(t("Give the video a title.", "Donnez un titre à la vidéo."));
  if (!(format in FORMAT_LABEL)) return fail(t("Pick a format.", "Choisissez un format."));
  if (!ASPECTS.includes(aspect as (typeof ASPECTS)[number])) return fail(t("Pick an aspect ratio.", "Choisissez un format d'image."));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("videos")
    .insert({
      client_id: clientId,
      title,
      format,
      aspect,
      brief: optionalText(formData, "brief"),
      editor_id: optionalText(formData, "editorId"),
      videographer_id: optionalText(formData, "videographerId"),
      due_on: optionalText(formData, "dueOn"),
      created_by: viewer.id,
    })
    .select("id")
    .single();
  if (error) return fail(t("Couldn't create the video.", "Impossible de créer la vidéo."));

  await (await agencyDb()).from("scripts").insert({ video_id: data.id });
  await notify(
    { videoId: data.id, editor: true, videographer: true, exclude: viewer.id },
    { kind: "assigned", title: l(`New video: ${title}`, `Nouvelle vidéo : ${title}`), body: l("You've been assigned to it.", "Elle vous est confiée.") },
  );
  redirect(`/videos/${data.id}`);
}

export async function updateVideo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const patch: Database["public"]["Tables"]["videos"]["Update"] = {
    title: text(formData, "title") || video.title,
    brief: optionalText(formData, "brief"),
    due_on: optionalText(formData, "dueOn"),
  };
  const format = text(formData, "format");
  if (format in FORMAT_LABEL) patch.format = format as VideoFormat;
  const aspect = text(formData, "aspect");
  if (ASPECTS.includes(aspect as (typeof ASPECTS)[number])) patch.aspect = aspect;

  // Only the studio manager reassigns people.
  if (viewer.role === "admin") {
    patch.editor_id = optionalText(formData, "editorId");
    patch.videographer_id = optionalText(formData, "videographerId");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("videos").update(patch).eq("id", videoId);
  if (error) return fail(t("Couldn't save the video.", "Impossible d'enregistrer la vidéo."));

  if (viewer.role === "admin") {
    if (patch.editor_id && patch.editor_id !== video.editor_id) {
      await notify({ videoId, editor: true }, { kind: "assigned", title: l(`You're editing: ${video.title}`, `Vous montez : ${video.title}`) });
    }
    if (patch.videographer_id && patch.videographer_id !== video.videographer_id) {
      await notify({ videoId, videographer: true }, { kind: "assigned", title: l(`You're shooting: ${video.title}`, `Vous tournez : ${video.title}`) });
    }
  }
  refresh();
  return done(t("Saved.", "Enregistré."));
}

export async function deleteVideo(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin");
  const t = await getT();
  const video = await visibleVideo(text(formData, "videoId"));
  if (!video) return fail(t("This video is already gone. Reload the page.", "Cette vidéo n'existe plus. Rechargez la page."));
  if (!(await removeVideo(await agencyDb(), video.id))) return fail(t("Couldn't delete the video. Try again.", "Impossible de supprimer la vidéo. Réessayez."));
  // Its shoot and its posting date leave everyone's Google Calendar.
  schedulePush(viewer.agencyId);
  return done();
}

export async function markDelivered(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));
  if (video.status !== "approved") return fail(t("Only approved videos can be delivered.", "Seules les vidéos approuvées peuvent être livrées."));
  await (await agencyDb()).from("videos").update({ status: "delivered" }).eq("id", videoId);
  await notify(
    { videoId, clients: true, editor: true, admins: true, exclude: viewer.id },
    { kind: "delivered", title: l(`Delivered: ${video.title}`, `Vidéo livrée : ${video.title}`) },
  );
  refresh();
  return done();
}

// ---------------------------------------------------------------- shoots

export async function scheduleShoot(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const videoId = text(formData, "videoId");
  const video = await visibleVideo(videoId);
  if (!video) return fail(t("Video not found.", "Vidéo introuvable."));

  const startsAt = text(formData, "startsAt");
  const endsAt = optionalText(formData, "endsAt");
  const tz = Number(text(formData, "tzOffset") || "0");
  if (!startsAt) return fail(t("Pick when the shoot starts.", "Choisissez quand le tournage commence."));
  // datetime-local has no zone; the browser sends its offset so we store the right instant.
  const toIso = (local: string) => new Date(Date.parse(local + "Z") + tz * 60_000).toISOString();
  const starts = toIso(startsAt);
  const ends = endsAt ? toIso(endsAt) : null;
  if (ends && ends <= starts) return fail(t("The shoot has to end after it starts.", "Le tournage doit finir après son début."));

  const supabase = await createClient();
  const { error } = await supabase.from("shoots").insert({
    video_id: videoId,
    starts_at: starts,
    ends_at: ends,
    location: optionalText(formData, "location"),
    needs: optionalText(formData, "needs"),
  });
  if (error) return fail(t("Couldn't schedule the shoot.", "Impossible de planifier le tournage."));
  schedulePush(viewer.agencyId);

  await notify(
    { videoId, videographer: true, exclude: viewer.id },
    { kind: "shoot_scheduled", title: l(`Shoot scheduled: ${video.title}`, `Tournage planifié : ${video.title}`) },
  );
  refresh();
  return done(t("Shoot scheduled.", "Tournage planifié."));
}

export async function deleteShoot(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("admin", "editor");
  const t = await getT();
  const { error, count } = await (await createClient()).from("shoots").delete({ count: "exact" }).eq("id", text(formData, "shootId"));
  if (error || !count) return fail(t("Couldn't remove the shoot. Reload the page and try again.", "Impossible de retirer le tournage. Rechargez la page et réessayez."));
  schedulePush(viewer.agencyId);
  return done();
}
