import { l, type L } from "../i18n.ts";

// Emails read from a person's Microsoft 365 mailbox (Microsoft Graph), turned into what the
// contact's file keeps. Plain functions (mail-shape.test.ts).

// What each person's sign-in asks for: to read their mail, and to send from it.
export const MAIL_SCOPES = "offline_access openid email User.Read Mail.ReadWrite Mail.Send";
// The fields read from each message.
export const MESSAGE_FIELDS = "id,internetMessageId,subject,body,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,webLink,isDraft";

type Address = { emailAddress?: { address?: string | null; name?: string | null } | null };
export type GraphMessage = {
  id?: string;
  internetMessageId?: string | null;
  subject?: string | null;
  body?: { contentType?: string; content?: string | null } | null;
  from?: Address | null;
  toRecipients?: Address[] | null;
  ccRecipients?: Address[] | null;
  receivedDateTime?: string | null;
  sentDateTime?: string | null;
  hasAttachments?: boolean | null;
  webLink?: string | null;
  isDraft?: boolean | null;
};

export type KeptEmail = {
  internetId: string;
  messageId: string | null;
  direction: "in" | "out";
  from: string | null;
  to: string[];
  subject: string | null;
  body: string | null;
  attachments: number;
  link: string | null;
  sentAt: string;
  // Every address on it but the mailbox's own: who it could be about.
  others: string[];
};

const address = (a: Address | null | undefined) => a?.emailAddress?.address?.trim().toLowerCase() || null;

// Where a reply's quoted history starts, in Outlook, Gmail and Apple Mail, French and English.
const QUOTED = [
  /^-{2,}\s*(original message|message d'origine|message original)\s*-{2,}/im,
  /^_{10,}\s*$/m,
  /^(from|de)\s*:.*\n(sent|envoyé|date)\s*:/im,
  /^on .{6,120} wrote:\s*$/im,
  /^le .{6,120} a écrit\s*:\s*$/im,
  /^>.*$/m,
];

// The new part of an email: its quoted history and the blank lines around it cut away.
export function cleanBody(text: string | null | undefined) {
  let body = (text ?? "").replace(/\r\n?/g, "\n");
  for (const marker of QUOTED) {
    const at = body.search(marker);
    if (at > 0) body = body.slice(0, at);
  }
  return body.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20_000) || null;
}

// One message as the file keeps it, from the side of the mailbox it was read in. Drafts and
// messages without a sender are skipped.
export function keptEmail(m: GraphMessage, mailbox: string): KeptEmail | null {
  if (m.isDraft) return null;
  const from = address(m.from);
  const to = [...(m.toRecipients ?? []), ...(m.ccRecipients ?? [])].map(address).filter((a): a is string => !!a);
  const at = m.sentDateTime || m.receivedDateTime;
  const internetId = m.internetMessageId?.trim() || (m.id ? `graph:${m.id}` : null);
  if (!from || !at || !internetId) return null;
  const own = mailbox.toLowerCase();
  const out = from === own;
  return {
    internetId: internetId.slice(0, 500),
    messageId: m.id?.slice(0, 500) ?? null,
    direction: out ? "out" : "in",
    from,
    to: [...new Set(to)].slice(0, 50),
    subject: m.subject?.replace(/\s+/g, " ").trim().slice(0, 500) || null,
    body: cleanBody(m.body?.content),
    attachments: m.hasAttachments ? 1 : 0,
    link: m.webLink?.slice(0, 2000) ?? null,
    sentAt: new Date(at).toISOString(),
    others: [...new Set([from, ...to])].filter((a) => a !== own),
  };
}

// Microsoft's refusals, in words a studio manager can act on.
export function mailProblem(error: string | null | undefined, description: string | null | undefined): L {
  const d = description ?? "";
  if (/AADSTS7000215|AADSTS7000222/.test(d)) return l("Microsoft refused the client secret (wrong, or expired). Make a new one and paste its Value.", "Microsoft a refusé le secret client (erroné ou expiré). Créez-en un nouveau et collez sa Valeur.");
  if (/AADSTS700016/.test(d)) return l("Microsoft doesn't know this Application (client) ID in this directory.", "Microsoft ne reconnaît pas cet ID d'application (client) dans cet annuaire.");
  if (/AADSTS90002|AADSTS900023/.test(d)) return l("Microsoft doesn't know this Directory (tenant) ID.", "Microsoft ne reconnaît pas cet ID de l'annuaire (locataire).");
  if (/AADSTS65001|AADSTS90094|consent/i.test(d)) return l("The permissions weren't approved. A Microsoft 365 administrator presses “Grant admin consent” on the app.", "Les autorisations n'ont pas été approuvées. Un administrateur Microsoft 365 appuie sur « Accorder le consentement administrateur » sur l'app.");
  if (error === "invalid_grant") return l("The mailbox's sign-in has ended. Connect it again.", "La connexion à la boîte a pris fin. Reconnectez-la.");
  return l("Microsoft refused. Check the three values, then try again.", "Microsoft a refusé. Vérifiez les trois valeurs, puis réessayez.");
}
