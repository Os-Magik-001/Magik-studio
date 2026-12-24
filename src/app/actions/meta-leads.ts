"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { done, fail, type ActionResult } from "@/lib/action-result";
import { crmViewer } from "@/lib/crm/data";
import { syncLeads } from "@/lib/crm/meta-leads";
import { getT } from "@/lib/i18n-server";

// CRM > Meta ads: which Pages feed the CRM, and reading their new leads.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The Pages whose lead forms feed the CRM, and whose leads each one brings. The studio manager's.
export async function saveLeadPages(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const { viewer, db } = await crmViewer();
  const t = await getT();
  if (viewer.role !== "admin") return fail(t("Only the studio's manager picks the Pages.", "Seul le gestionnaire du studio choisit les Pages."));
  const on = new Set(formData.getAll("page").filter((v): v is string => typeof v === "string" && UUID.test(v)));
  const [{ data: sources }, { data: clients }] = await Promise.all([db.from("lead_sources").select("id, active, client_id"), db.from("clients").select("id").limit(1000)]);
  const turnOn = (sources ?? []).filter((s) => !s.active && on.has(s.id)).map((s) => s.id);
  const turnOff = (sources ?? []).filter((s) => s.active && !on.has(s.id)).map((s) => s.id);
  if (turnOn.length) await db.from("lead_sources").update({ active: true, sync_error: null }).in("id", turnOn);
  if (turnOff.length) await db.from("lead_sources").update({ active: false }).in("id", turnOff);
  const known = new Set((clients ?? []).map((c) => c.id));
  for (const s of sources ?? []) {
    const wanted = formData.get(`client:${s.id}`);
    if (typeof wanted !== "string" || (wanted && !known.has(wanted))) continue;
    if ((wanted || null) !== s.client_id) await db.from("lead_sources").update({ client_id: wanted || null }).eq("id", s.id);
  }
  if (turnOn.length) {
    const agency = viewer.agencyId;
    after(() => syncLeads(agency, { costs: true }).catch((e) => console.error("[crm] meta leads", e)));
  }
  refresh();
  return done(turnOn.length ? t("Saved. The leads arrive in about a minute.", "Enregistré. Les leads arrivent dans une minute environ.") : t("Saved.", "Enregistré."));
}

// Read the new leads now (the Refresh button), and what the ads cost.
export async function refreshLeads(): Promise<ActionResult> {
  const { viewer } = await crmViewer();
  const t = await getT();
  const got = await syncLeads(viewer.agencyId, { costs: true });
  refresh();
  if (got.failed && !got.added && !got.again) return fail(t("Meta didn't give the leads this time. See the note under the Page.", "Meta n'a pas donné les leads cette fois. Voyez la note sous la Page."));
  const n = got.added + got.again;
  return done(n ? t(`${n} new ${n === 1 ? "lead" : "leads"}.`, `${n} ${n === 1 ? "nouveau lead" : "nouveaux leads"}.`) : t("Up to date: no new lead.", "À jour : aucun nouveau lead."));
}
