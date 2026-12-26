import type { Role } from "@/lib/auth";

// Where a notification takes each role: shared by the Notifications window and the
// notification center in the menu bar.
export function notificationHref(role: Role, n: { video_id: string | null; client_id: string | null; kind: string }): string | null {
  if (n.kind === "website_missing" || n.kind === "website") return role === "client" ? "/website" : n.client_id ? `/clients/${n.client_id}` : null;
  // Someone booked a call on a seller's link.
  if (n.kind === "crm_comment") return role === "admin" || role === "seller" ? "/crm/calls" : null;
  // Facebook's access for the lead ads ended: where a manager connects again.
  if (n.kind === "crm_meta_ended") return role === "admin" ? "/crm/ads" : null;
  // A contact texted the studio's number.
  if (n.kind === "crm_text") return role === "admin" || role === "seller" ? "/crm/messages?show=unread" : null;
  // A contact at the quote stage didn't reach Zoho: the list of what didn't go, for a manager.
  if (n.kind === "crm_zoho") return role === "admin" ? "/crm/zoho" : role === "seller" ? "/crm" : null;
  // Someone's mailbox stopped answering: where they sign in again.
  if (n.kind === "crm_mail_ended") return role === "admin" || role === "seller" ? "/crm/mail" : null;
  if (n.kind.startsWith("crm")) return role === "admin" || role === "seller" ? "/crm" : null;
  if (n.kind.startsWith("lead")) return role === "admin" || role === "seller" ? "/sales" : null;
  // A connection to Instagram, Facebook or Google ended: where it is connected again.
  if (n.kind === "account_analytics") return role === "client" ? "/analytics/pages" : role === "admin" || role === "editor" ? `/analytics/pages?for=${n.client_id ?? "studio"}` : null;
  // Clips cut from long footage are ready, or couldn't be made.
  if (n.kind.startsWith("clips_")) return role === "admin" || role === "editor" ? "/clips" : null;
  // A trial reel went out, was refused, or ended its three days.
  if (n.kind.startsWith("trial")) return role === "admin" || role === "editor" ? "/trials" : null;
  // Footage from the Filming Director is ready.
  if (n.kind.startsWith("film")) return role === "seller" || role === "support" ? null : "/director";
  // A client booked or called off a shoot.
  if (n.kind === "shoot_booked" || n.kind === "shoot_cancelled") {
    if (role === "videographer" || role === "admin") return n.video_id && n.kind === "shoot_booked" ? `/shoots/${n.video_id}` : "/shoots";
    return role === "client" ? "/pipeline/book" : null;
  }
  // A franchise's news, for the first studio's owner; then a franchise's own, for its managers.
  if (n.kind.startsWith("franchises")) return role === "admin" ? "/franchises" : null;
  if (n.kind === "franchise_client" && n.client_id) return role === "admin" ? `/clients/${n.client_id}` : null;
  if (n.kind.startsWith("franchise")) return role === "admin" ? "/franchise" : null;
  // A client said how their shoot went: only the managers read it.
  if (n.kind === "shoot_rated") return role === "admin" ? "/shoots/ratings" : null;
  // A client wants a logo made by a designer, or theirs is ready.
  if (n.kind.startsWith("logo_")) return role === "client" ? "/brand" : (role === "admin" || role === "editor") && n.client_id ? `/clients/${n.client_id}` : null;
  // A client wants a call, or called; the studio tried to reach them, or will call back.
  if (n.kind.startsWith("support")) return role === "client" ? "/service" : role === "videographer" ? null : n.client_id ? `/service?client=${n.client_id}` : "/service";
  // A card or a payment: the client's own invoices, the managers' payments.
  if (n.kind.startsWith("payment")) return role === "client" ? "/account/documents" : role === "admin" ? "/onboarding/payments" : null;
  if (n.kind.startsWith("referral")) return "/referrals";
  if (n.kind.startsWith("calendar")) return "/calendar";
  if (n.kind.startsWith("help")) return role === "admin" ? "/help?inbox=1" : "/help";
  // News about a client's month (several videos): each role's list of them.
  if (!n.video_id && n.client_id) {
    if (role === "client") return "/pipeline";
    if (role === "videographer") return "/shoots";
    if (role === "admin" || role === "editor") return `/clients/${n.client_id}/production`;
    if (role === "support") return n.kind.startsWith("onboarding") ? "/onboarding" : `/service/videos?client=${n.client_id}`;
    return role === "seller" ? "/onboarding" : null;
  }
  // The client service follows the videos from its own app.
  if (role === "support") return n.video_id ? `/service/videos/${n.video_id}` : null;
  if (!n.video_id) return n.kind.startsWith("onboarding") && (role === "admin" || role === "seller") ? "/onboarding" : null;
  if (role === "client") return `/review/${n.video_id}`;
  if (role === "videographer") return `/shoots/${n.video_id}`;
  return ["comment", "version_ready", "version_sent", "approved", "changes_requested"].includes(n.kind) ? `/review/${n.video_id}` : `/videos/${n.video_id}`;
}
