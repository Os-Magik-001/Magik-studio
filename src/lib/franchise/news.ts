import type { Franchise } from "./data";
import { ofMonth } from "./share";
import { stepByKey } from "./steps";
import { l, type L } from "../i18n";

// What waits for the first studio's owner across the franchises, the most pressing first.
export type News = { key: string; id: string; tone: "danger" | "accent" | "warning"; text: L };

export function newsOf(all: Franchise[], quietAfterDays = 14, now = Date.now()): News[] {
  const out: News[] = [];
  for (const f of all) {
    for (const s of f.statements) {
      if (s.state === "late") out.push({ key: s.id, id: f.id, tone: "danger", text: l(`${f.name}: the statement ${ofMonth(s.month, "en")} is late`, `${f.name} : le relevé ${ofMonth(s.month, "fr")} est en retard`) });
      if (s.state === "sent") out.push({ key: s.id, id: f.id, tone: "accent", text: l(`${f.name} paid its statement ${ofMonth(s.month, "en")}: check you received it`, `${f.name} a payé son relevé ${ofMonth(s.month, "fr")} : vérifiez que vous l'avez reçu`) });
    }
    if (f.status === "setup" && f.steps.ready) out.push({ key: `${f.id}-ready`, id: f.id, tone: "accent", text: l(`${f.name} is ready: launch it`, `${f.name} est prête : lancez-la`) });
    else if (f.status === "setup" && f.steps.next && stepByKey(f.steps.next).lane === "house") {
      const step = stepByKey(f.steps.next);
      out.push({ key: `${f.id}-step`, id: f.id, tone: "warning", text: l(`${f.name}, up to you: ${step.label.en.toLowerCase()}`, `${f.name}, à vous : ${step.label.fr.toLowerCase()}`) });
    }
    // A running franchise nobody opens any more.
    const last = [f.seenAt, f.movedAt, f.launchedAt].filter((x): x is string => !!x).sort().at(-1);
    if (f.status === "active" && !f.paused && last && now - Date.parse(last) > quietAfterDays * 86_400_000) out.push({ key: `${f.id}-quiet`, id: f.id, tone: "warning", text: l(`${f.name}: no activity for ${Math.floor((now - Date.parse(last)) / 86_400_000)} days`, `${f.name} : aucune activité depuis ${Math.floor((now - Date.parse(last)) / 86_400_000)} jours`) });
  }
  const order = { danger: 0, accent: 1, warning: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
