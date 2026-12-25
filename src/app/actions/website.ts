"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth";
import { notifySales } from "@/lib/notify";
import { agencyDb } from "@/lib/supabase/agency";
import { done, fail, optionalText, text, type ActionResult } from "@/lib/action-result";
import { getBrand } from "@/lib/brand-server";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";

// A client tells the studio they'd like a website, or a change to theirs.
export async function requestWebsite(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const viewer = await requireRole("client");
  const t = await getT();
  if (!viewer.clientId) return fail(t("Your account isn't linked to a business yet.", "Votre compte n'est pas encore lié à une entreprise."));
  const kind = text(formData, "kind") === "change" ? "change" : "interest";
  const message = optionalText(formData, "message")?.slice(0, 2000) ?? undefined;
  if (kind === "change" && !message) return fail(t("Say what you'd like changed.", "Dites ce que vous voulez changer."));
  const { data: client } = await (await agencyDb()).from("clients").select("name").eq("id", viewer.clientId).maybeSingle();
  const name = client?.name ?? "";
  const { short } = await getBrand();
  await notifySales(viewer.clientId, {
    kind: "website_request",
    title: kind === "change" ? l(`${name} would like a change to their website`, `${name} : changement demandé au site web`) : l(`${name} would like a website with ${short}`, `${name} aimerait un site web avec ${short}`),
    body: message,
  });
  return done(kind === "change" ? t("Sent. The studio will get back to you.", "Envoyé. Le studio vous répondra.") : t("Thanks! The studio will reach out about your website.", "Merci! Le studio vous contactera au sujet de votre site web."));
}

// The studio manager records the client's website made by the studio.
export async function saveClientWebsite(_: ActionResult, formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const t = await getT();
  const clientId = text(formData, "clientId");
  const status = text(formData, "status");
  const url = optionalText(formData, "siteUrl");
  const adminUrl = optionalText(formData, "siteAdminUrl");
  if (!["none", "building", "live"].includes(status)) return fail(t("Pick where the website is.", "Choisissez l'état du site web."));
  const valid = (u: string | null) => !u || /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(u);
  if (!valid(url) || !valid(adminUrl)) return fail(t("Addresses start with https://", "Les adresses commencent par https://"));
  if (status === "live" && !url) return fail(t("A live website needs its address.", "Un site en ligne a besoin de son adresse."));
  const { error } = await (await agencyDb()).from("clients").update({ site_status: status, site_url: url, site_admin_url: adminUrl }).eq("id", clientId);
  if (error) return fail(t("Couldn't save the website.", "Impossible d'enregistrer le site web."));
  refresh();
  return done(t("Saved. The client sees it in their Website app.", "Enregistré. Le client le voit dans son app Site web."));
}
