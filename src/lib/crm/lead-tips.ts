// What to do with the leads of the studio's Meta ads, worked out from its own numbers: how fast
// and how often they are called, which of them are waiting, and which ads bring people who book
// (and at what cost). Rules, not guesses: a tip only appears when the numbers show it, with
// enough leads behind it, and it names its figure. Pure, in English or in French: tested in
// src/lib/crm/lead-tips.test.ts.

export type TipLead = {
  id: string;
  name: string;
  status: string;
  ownerId: string | null;
  // When the person first sent a form.
  at: string;
  followUpAt: string | null;
  adId: string | null;
  adName: string | null;
  formName: string | null;
  platform: "facebook" | "instagram" | null;
};
export type TipCall = { leadId: string; outcome: string; calledAt: string };
export type TipAd = { adId: string; name: string | null; campaign: string | null; status: string | null; currency: string | null; spend7: number; spend30: number; leads7: number; leads30: number };

export type LeadTip = { id: string; group: "fix" | "try" | "keep"; title: string; action: string; weight: number };

export type AdLine = { adId: string; name: string; campaign: string | null; leads: number; called: number; reached: number; booked: number; won: number; spend: number | null; currency: string | null; perLead: number | null; perMeeting: number | null; running: boolean | null };

export type LeadStats = {
  week: number;
  month: number;
  waiting: number;
  // Minutes the oldest lead nobody called has waited.
  oldestWait: number | null;
  // The middle time from a lead's arrival to its first call, in minutes (leads called at all).
  firstCall: number | null;
  // Of the leads called, the share called within 5 minutes.
  within5: number | null;
  // Of the leads called, the share who picked up at least once.
  reached: number | null;
  // Of all the leads, the share with a meeting booked (or won).
  booked: number | null;
  spend: number | null;
  currency: string | null;
  perLead: number | null;
  perMeeting: number | null;
};

const REACHED = new Set(["talked", "booked", "not_interested", "call_back"]);
const TRIED = new Set(["no_answer", "voicemail"]);
const MIN = 60_000;
const DAY = 86_400_000;

const median = (values: number[]) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function wordsFor(lang: "en" | "fr") {
  const fr = lang === "fr";
  const locale = fr ? "fr-CA" : "en-CA";
  return {
    fr,
    // "4 min", "2 h 15", "3 days"
    wait: (minutes: number) => {
      const m = Math.max(0, Math.round(minutes));
      if (m < 60) return `${m} min`;
      if (m < 48 * 60) return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
      const d = Math.round(m / 1440);
      return fr ? `${d} jours` : `${d} days`;
    },
    pct: (share: number) => `${Math.round(share * 100)}${fr ? " %" : "%"}`,
    money: (value: number, currency: string | null) => {
      try {
        return new Intl.NumberFormat(locale, { style: "currency", currency: currency || "CAD", maximumFractionDigits: value >= 100 ? 0 : 2 }).format(value);
      } catch {
        return `${value.toFixed(2)} ${currency ?? ""}`.trim();
      }
    },
    // "«Spring promo»" / "“Spring promo”"
    quote: (text: string) => (fr ? `« ${text.length > 48 ? `${text.slice(0, 47)}…` : text} »` : `“${text.length > 48 ? `${text.slice(0, 47)}…` : text}”`),
    count: (n: number, one: string, many: string) => `${n} ${n === 1 || (fr && n === 0) ? one : many}`,
    hour: (h: number) => (fr ? `${h} h` : `${h % 12 || 12} ${h < 12 ? "a.m." : "p.m."}`),
  };
}

const hourIn = (iso: string, zone: string) => {
  try {
    return Number(new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso))) % 24;
  } catch {
    return new Date(iso).getUTCHours();
  }
};

// `from`: the monthly report's start of the month; else the last 30 days.
export function leadAdvice(input: { leads: TipLead[]; calls: TipCall[]; ads: TipAd[]; now: number; zone: string; from?: number }, lang: "en" | "fr" = "en"): { tips: LeadTip[]; stats: LeadStats; ads: AdLine[] } {
  const w = wordsFor(lang);
  const { fr } = w;
  const { now } = input;
  // The last 30 days, or the month asked for: what the tips are about.
  const from = input.from ?? now - 30 * DAY;
  const leads = input.leads.filter((l) => Date.parse(l.at) >= from);
  const ids = new Set(leads.map((l) => l.id));
  const callsOf = new Map<string, TipCall[]>();
  for (const c of [...input.calls].filter((c) => ids.has(c.leadId)).sort((a, b) => a.calledAt.localeCompare(b.calledAt))) callsOf.set(c.leadId, [...(callsOf.get(c.leadId) ?? []), c]);
  const tips: LeadTip[] = [];
  const add = (tip: LeadTip) => tips.push(tip);

  // ---------------------------------------------------------------- the numbers
  const open = (l: TipLead) => l.status === "new" || l.status === "contacted" || l.status === "call_booked" || l.status === "quote";
  const waiting = leads.filter((l) => l.status === "new" && !(callsOf.get(l.id) ?? []).length);
  const oldestWait = waiting.length ? Math.max(...waiting.map((l) => (now - Date.parse(l.at)) / MIN)) : null;
  const called = leads.filter((l) => (callsOf.get(l.id) ?? []).length);
  const firstDelays = called.map((l) => Math.max(0, (Date.parse(callsOf.get(l.id)![0].calledAt) - Date.parse(l.at)) / MIN));
  const firstCall = called.length >= 3 ? median(firstDelays) : null;
  const within5 = called.length >= 3 ? firstDelays.filter((d) => d <= 5).length / called.length : null;
  const wasReached = (l: TipLead) => (callsOf.get(l.id) ?? []).some((c) => REACHED.has(c.outcome));
  const reached = called.length >= 3 ? called.filter(wasReached).length / called.length : null;
  const didBook = (l: TipLead) => l.status === "call_booked" || l.status === "quote" || l.status === "won" || (callsOf.get(l.id) ?? []).some((c) => c.outcome === "booked");
  const bookedCount = leads.filter(didBook).length;
  const booked = leads.length >= 3 ? bookedCount / leads.length : null;

  const ads = input.ads;
  const currency = ads.find((a) => a.currency)?.currency ?? null;
  const spend = ads.length ? ads.reduce((s, a) => s + a.spend30, 0) : null;
  const metaLeads = ads.reduce((s, a) => s + a.leads30, 0);
  const perLead = spend !== null && (metaLeads || leads.length) ? spend / (metaLeads || leads.length) : null;
  const perMeeting = spend !== null && bookedCount ? spend / bookedCount : null;

  // By ad: our leads and what became of them, with Meta's cost beside them.
  const byAd = new Map<string, AdLine>();
  for (const l of leads) {
    if (!l.adId) continue;
    const line = byAd.get(l.adId) ?? { adId: l.adId, name: l.adName ?? l.adId, campaign: null, leads: 0, called: 0, reached: 0, booked: 0, won: 0, spend: null, currency: null, perLead: null, perMeeting: null, running: null };
    line.leads++;
    if ((callsOf.get(l.id) ?? []).length) line.called++;
    if (wasReached(l)) line.reached++;
    if (didBook(l)) line.booked++;
    if (l.status === "won") line.won++;
    byAd.set(l.adId, line);
  }
  for (const a of ads) {
    const line = byAd.get(a.adId) ?? { adId: a.adId, name: a.name ?? a.adId, campaign: null, leads: 0, called: 0, reached: 0, booked: 0, won: 0, spend: null, currency: null, perLead: null, perMeeting: null, running: null };
    line.name = a.name ?? line.name;
    line.campaign = a.campaign;
    line.spend = a.spend30;
    line.currency = a.currency;
    const count = a.leads30 || line.leads;
    line.perLead = count ? a.spend30 / count : null;
    line.perMeeting = line.booked ? a.spend30 / line.booked : null;
    line.running = a.status ? a.status === "ACTIVE" : null;
    byAd.set(a.adId, line);
  }
  const adLines = [...byAd.values()].filter((a) => a.leads || (a.spend ?? 0) > 0).sort((a, b) => b.leads - a.leads || (b.spend ?? 0) - (a.spend ?? 0));

  // ---------------------------------------------------------------- what to do
  if (waiting.length && oldestWait !== null) {
    add({
      id: "waiting",
      group: "fix",
      weight: 1000 + waiting.length,
      title: fr
        ? `${w.count(waiting.length, "lead attend", "leads attendent")} un premier appel. Le plus ancien attend depuis ${w.wait(oldestWait)}.`
        : `${w.count(waiting.length, "lead is", "leads are")} waiting for a first call. The oldest has waited ${w.wait(oldestWait)}.`,
      action: fr
        ? "Appelez-les maintenant, en commençant par les plus récents : ils ont encore votre pub en tête. Ils sont en haut de la liste dans Appeler."
        : "Call them now, newest first: they still have your ad in mind. They are at the top of the list in Call.",
    });
  }

  if (firstCall !== null && called.length >= 5) {
    // Their own proof: leads called within an hour against the others, when both have enough.
    const quick = called.filter((l, i) => firstDelays[i] <= 60);
    const slow = called.filter((l, i) => firstDelays[i] > 60);
    const rate = (list: TipLead[]) => list.filter(wasReached).length / list.length;
    const proof =
      quick.length >= 5 && slow.length >= 5 && rate(quick) > rate(slow) + 0.1
        ? fr
          ? ` Ceux appelés dans l'heure ont répondu ${w.pct(rate(quick))} du temps, les autres ${w.pct(rate(slow))}.`
          : ` The ones called within the hour answered ${w.pct(rate(quick))} of the time, the others ${w.pct(rate(slow))}.`
        : "";
    if (firstCall > 15) {
      add({
        id: "slow",
        group: "fix",
        weight: 800 + Math.min(150, firstCall / 10),
        title: fr ? `Un nouveau lead attend ${w.wait(firstCall)} en moyenne avant votre premier appel.${proof}` : `A new lead waits ${w.wait(firstCall)} on average before your first call.${proof}`,
        action: fr
          ? "Visez moins de 5 minutes : gardez l'app ouverte pendant les heures de travail. Chaque nouveau lead s'affiche en haut de l'écran, avec le bouton Appeler."
          : "Aim for under 5 minutes: keep the app open during work hours. Each new lead drops down at the top of the screen, with a Call button.",
      });
    } else if (firstCall <= 5) {
      add({
        id: "fast",
        group: "keep",
        weight: 200,
        title: fr ? `Vous rappelez un nouveau lead en ${w.wait(firstCall)} en moyenne.${proof}` : `You call a new lead back in ${w.wait(firstCall)} on average.${proof}`,
        action: fr ? "Continuez : c'est là que les leads répondent le plus." : "Keep it up: that is when leads answer most.",
      });
    }
  }

  // One or two tries without an answer, no call-back set, a day later.
  const dropped = leads.filter((l) => {
    const calls = callsOf.get(l.id) ?? [];
    return open(l) && !l.followUpAt && calls.length > 0 && calls.length <= 2 && calls.every((c) => TRIED.has(c.outcome)) && now - Date.parse(calls.at(-1)!.calledAt) > DAY;
  });
  if (dropped.length >= 2) {
    const reachedLeads = called.filter(wasReached);
    const later = reachedLeads.filter((l) => !REACHED.has(callsOf.get(l.id)![0].outcome)).length;
    add({
      id: "tries",
      group: "fix",
      weight: 600 + dropped.length,
      title: fr ? `${w.count(dropped.length, "lead n'a", "leads n'ont")} eu qu'un ou deux essais sans réponse, et aucun rappel prévu.` : `${w.count(dropped.length, "lead got", "leads got")} only one or two tries with no answer, and no call-back set.`,
      action:
        (reachedLeads.length >= 4 && later > 0
          ? fr
            ? `${later} de vos ${reachedLeads.length} leads joints ont répondu au 2e essai ou plus tard. `
            : `${later} of your ${reachedLeads.length} reached leads picked up on the 2nd try or later. `
          : "") +
        (fr ? "Prévoyez un rappel pour chacun, à un autre moment de la journée, et laissez un message au deuxième essai." : "Set a call-back for each one, at another time of day, and leave a voicemail on the second try."),
    });
  }

  // In conversation, but no next call.
  const stale = leads.filter((l) => l.status === "contacted" && !l.followUpAt && (callsOf.get(l.id) ?? []).some((c) => REACHED.has(c.outcome)) && now - Date.parse((callsOf.get(l.id) ?? []).at(-1)!.calledAt) > 7 * DAY);
  if (stale.length >= 2) {
    add({
      id: "stale",
      group: "fix",
      weight: 500 + stale.length,
      title: fr ? `${w.count(stale.length, "lead joint n'a", "leads joints n'ont")} plus de nouvelles depuis plus d'une semaine.` : `${w.count(stale.length, "lead you reached has", "leads you reached have")} heard nothing for over a week.`,
      action: fr ? "Rappelez-les avec une raison précise (une place libre, une offre du mois), ou passez-les en « Perdu »." : "Call them back with a clear reason (an opening, this month's offer), or move them to Lost.",
    });
  }

  const unowned = leads.filter((l) => open(l) && !l.ownerId && now - Date.parse(l.at) > 60 * MIN);
  if (unowned.length >= 3) {
    add({
      id: "owner",
      group: "try",
      weight: 300 + unowned.length,
      title: fr ? `${unowned.length} leads ouverts n'ont personne d'assigné.` : `${unowned.length} open leads have nobody assigned.`,
      action: fr ? "La première personne qui appelle un lead le garde. Vous pouvez aussi les répartir vous-même, dans leur fiche (Coordonnées)." : "The first person who calls a lead keeps it. You can also share them out yourself, on their page (Details).",
    });
  }

  // The ads: cost, and what their leads became.
  const priced = adLines.filter((a) => a.perLead !== null && (a.spend ?? 0) > 0 && a.leads >= 3);
  const typical = median(priced.map((a) => a.perLead!));
  const best = [...priced].sort((a, b) => a.perLead! - b.perLead!)[0];
  for (const a of priced) {
    if (typical === null || priced.length < 2 || a.perLead! < typical * 2 || a === best) continue;
    add({
      id: `cost:${a.adId}`,
      group: "fix",
      weight: 450 + Math.min(100, a.spend ?? 0),
      title: fr
        ? `La pub ${w.quote(a.name)} coûte ${w.money(a.perLead!, a.currency)} par lead, ${Math.round(a.perLead! / typical)} fois votre coût habituel (${w.money(typical, a.currency)}).`
        : `The ad ${w.quote(a.name)} costs ${w.money(a.perLead!, a.currency)} a lead, ${Math.round(a.perLead! / typical)} times your usual cost (${w.money(typical, a.currency)}).`,
      action: best
        ? fr
          ? `Déplacez son budget vers ${w.quote(best.name)} (${w.money(best.perLead!, best.currency)} par lead), ou changez son image et sa première phrase.`
          : `Move its budget to ${w.quote(best.name)} (${w.money(best.perLead!, best.currency)} a lead), or change its picture and first line.`
        : fr
          ? "Changez son image et sa première phrase, ou coupez-la."
          : "Change its picture and first line, or stop it.",
    });
  }
  for (const a of input.ads) {
    // Spent this week, nothing to show for it, still running.
    const floor = Math.max(20, typical ?? 0);
    if (a.status !== "ACTIVE" || a.leads7 > 0 || a.spend7 < floor) continue;
    add({
      id: `idle:${a.adId}`,
      group: "fix",
      weight: 700 + Math.min(200, a.spend7),
      title: fr ? `La pub ${w.quote(a.name ?? a.adId)} a dépensé ${w.money(a.spend7, a.currency)} cette semaine sans amener un seul lead.` : `The ad ${w.quote(a.name ?? a.adId)} spent ${w.money(a.spend7, a.currency)} this week without bringing a single lead.`,
      action: fr ? "Mettez-la en pause dans le Gestionnaire de publicités, ou changez son image et son offre." : "Pause it in Ads Manager, or change its picture and offer.",
    });
  }
  // The ad whose leads book: the one to give more to.
  const booking = adLines.filter((a) => a.leads >= 5 && a.booked >= 2).sort((a, b) => b.booked / b.leads - a.booked / a.leads);
  if (booking.length) {
    const top = booking[0];
    const others = adLines.filter((a) => a !== top && a.leads >= 5);
    const rest = others.reduce((s, a) => s + a.leads, 0);
    const restBooked = others.reduce((s, a) => s + a.booked, 0);
    if (!others.length || (rest && top.booked / top.leads > restBooked / rest + 0.05)) {
      add({
        id: `book:${top.adId}`,
        group: "keep",
        weight: 400,
        title: fr
          ? `La pub ${w.quote(top.name)} amène des leads qui prennent rendez-vous : ${top.booked} sur ${top.leads}${top.perMeeting ? `, ${w.money(top.perMeeting, top.currency)} par rendez-vous` : ""}.`
          : `The ad ${w.quote(top.name)} brings leads who book: ${top.booked} of ${top.leads}${top.perMeeting ? `, ${w.money(top.perMeeting, top.currency)} a meeting` : ""}.`,
        action: fr ? "Donnez-lui plus de budget, et faites vos prochaines pubs avec le même message." : "Give it more budget, and build your next ads on the same message.",
      });
    }
  }

  // Wrong numbers, by form.
  const forms = new Map<string, { leads: number; wrong: number }>();
  for (const l of leads) {
    if (!l.formName) continue;
    const f = forms.get(l.formName) ?? { leads: 0, wrong: 0 };
    f.leads++;
    if ((callsOf.get(l.id) ?? []).some((c) => c.outcome === "wrong_number")) f.wrong++;
    forms.set(l.formName, f);
  }
  for (const [name, f] of forms) {
    if (f.leads < 5 || f.wrong < 2 || f.wrong / f.leads < 0.15) continue;
    add({
      id: `wrong:${name}`,
      group: "try",
      weight: 350 + f.wrong,
      title: fr ? `${f.wrong} leads sur ${f.leads} du formulaire ${w.quote(name)} avaient un mauvais numéro.` : `${f.wrong} of ${f.leads} leads from the form ${w.quote(name)} had a wrong number.`,
      action: fr
        ? "Dans Meta, passez ce formulaire en « Intention plus élevée » : la personne relit ses coordonnées avant d'envoyer."
        : "In Meta, switch this form to “Higher intent”: people review their details before sending.",
    });
  }

  // When they arrive: the three hours that bring the most.
  if (leads.length >= 15) {
    const hours = Array.from({ length: 24 }, () => 0);
    for (const l of leads) hours[hourIn(l.at, input.zone)]++;
    let start = 0;
    let most = -1;
    for (let h = 0; h < 24; h++) {
      const n = hours[h] + hours[(h + 1) % 24] + hours[(h + 2) % 24];
      if (n > most) [most, start] = [n, h];
    }
    const share = most / leads.length;
    if (share >= 0.3) {
      add({
        id: "hours",
        group: "try",
        weight: 250,
        // "7 p.m." already ends the sentence.
        title: (fr ? `${w.pct(share)} de vos leads arrivent entre ${w.hour(start)} et ${w.hour((start + 3) % 24)}.` : `${w.pct(share)} of your leads arrive between ${w.hour(start)} and ${w.hour((start + 3) % 24)}.`).replace(/\.\.$/, "."),
        action: fr ? "Ayez quelqu'un aux appels à ce moment-là. Sinon, appelez-les en premier le lendemain matin." : "Have someone on calls at that time. If not, call them first thing the next morning.",
      });
    }
  }

  tips.sort((a, b) => b.weight - a.weight);
  return {
    tips,
    stats: {
      week: leads.filter((l) => now - Date.parse(l.at) <= 7 * DAY).length,
      month: leads.length,
      waiting: waiting.length,
      oldestWait,
      firstCall,
      within5,
      reached,
      booked,
      spend,
      currency,
      perLead,
      perMeeting,
    },
    ads: adLines,
  };
}
