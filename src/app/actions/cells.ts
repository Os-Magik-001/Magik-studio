"use server";

import { refresh } from "next/cache";
import { done, fail, text, type ActionResult } from "@/lib/action-result";
import { getBrand } from "@/lib/brand-server";
import { crmViewer } from "@/lib/crm/data";
import { cellNotice, cellProblem } from "@/lib/crm/texts";
import { siteOrigin } from "@/lib/invites";
import { textCell } from "@/lib/phone/cells";
import { hookTexts, phoneLine } from "@/lib/phone/line";
import { e164 } from "@/lib/phone/number";
import { getT } from "@/lib/i18n-server";

// Texts on one's own cell (CRM › Texts): each seller or manager turns it on for themself.

// The cell's number: kept, then a first text goes to it, which says how it works.
export async function saveCell(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const typed = text(formData, "cell");
  if (!typed) return fail(t("Type your cell number.", "Entrez votre numéro de cell."));
  const number = e164(typed);
  if (!number) return fail(t("Check the number. Outside Canada and the United States, start with + and the country code.", "Vérifiez le numéro. Hors du Canada et des États-Unis, commencez par + et l'indicatif du pays."));
  const line = await phoneLine(viewer.agencyId);
  if (!line?.number) return fail(t("The studio's phone isn't set up yet.", "Le téléphone du studio n'est pas encore configuré."));
  if (number === line.number) return fail(t("That's the studio's number. Type your own cell.", "C'est le numéro du studio. Entrez votre propre cell."));
  const { data: taken } = await db.from("text_cells").select("user_id").eq("number", number).neq("user_id", viewer.id).maybeSingle();
  if (taken) return fail(t("Someone on the team already gets the texts on this number.", "Quelqu'un de l'équipe reçoit déjà les textos sur ce numéro."));
  const { error } = await db.from("text_cells").upsert({ user_id: viewer.id, number, active: true, problem: null, problem_at: null }, { onConflict: "user_id" });
  if (error) {
    console.error("[cells] save", error.message);
    return fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez."));
  }
  const origin = await siteOrigin();
  // The number's texts come to the app from now on, so answers from the cell do too. The cell
  // hears in the person's saved language, as for their notices.
  await hookTexts(viewer.agencyId, line, origin);
  const problem = await textCell(viewer.agencyId, { ...line, number: line.number }, { userId: viewer.id, number }, cellNotice((viewer.preferences.lang ?? "fr") === "fr", { kind: "welcome", studio: (await getBrand()).studio }), origin);
  refresh();
  if (problem) return fail(t(cellProblem(problem)));
  return done(t("Done. A text is on its way to your cell.", "C'est fait. Un texto s'en va vers votre cell."));
}

// Pause, start again, or take the cell out.
export async function changeCell(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  const what = text(formData, "do");
  const res =
    what === "remove"
      ? await db.from("text_cells").delete().eq("user_id", viewer.id)
      : what === "pause" || what === "resume"
        ? await db.from("text_cells").update({ active: what === "resume" }).eq("user_id", viewer.id)
        : null;
  if (!res || res.error) return fail(t("Couldn't save. Try again.", "Impossible d'enregistrer. Réessayez."));
  refresh();
  return done();
}
