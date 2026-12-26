// The two-agency leak test (white label, step 2). It sets up a second agency next to Magik in a
// LOCAL database, then checks from both sides that nothing crosses: every table through the
// signed-in person's access (RLS), writes aimed at the other agency, the storage buckets, and
// the database's own guard on rows that point into another agency.
//
//   supabase start, then:
//   node scripts/agency-walls.mjs <api url> <publishable key> <secret key> <an admin of the first agency's email> <their password>
//
// It refuses to run against anything but a local database. It exits 1 on any leak.
import { createClient } from "@supabase/supabase-js";

const [url, publishable, secret, firstEmail, firstPassword] = process.argv.slice(2);
if (!url || !publishable || !secret || !firstEmail || !firstPassword) throw new Error("usage: agency-walls.mjs <url> <publishable key> <secret key> <first agency admin email> <password>");
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error("This test writes rows: it only runs against a local database.");

const TABLES = [
  "agent_runs", "call_lines", "lead_emails", "lead_messages", "mail_apps", "mail_boxes", "shoot_calendars", "shoot_ratings", "text_cells", "zoho_links", "analytics_accounts", "analytics_apps", "analytics_breakdowns", "analytics_connections", "analytics_days", "analytics_posts", "brand_kits", "brand_questionnaires", "brand_strategies", "calendar_attendees", "calendar_events", "calendar_feeds", "calendar_google", "calendar_google_items", "card_charges", "client_cards",
  "client_inspirations", "client_invites", "client_logos", "client_team", "clients", "clip_projects", "clip_sources", "clips", "comments", "contracts", "credit_ledger", "edit_jobs", "film_sessions", "film_takes", "footage", "help_requests", "invoices",
  "lead_ad_months", "lead_ads", "lead_call_comments", "lead_calls", "lead_sources", "leads", "logo_requests", "meta_leads", "motion_prompts", "notifications", "onboardings", "packs", "phone_calls", "phone_lines", "profiles", "reference_library", "reference_videos", "referrals",
  "script_revisions", "scripts", "seller_calendars", "shoots", "sound_files", "sound_libraries", "stripe_links", "studio_settings", "support_calls", "support_requests", "text_agent_leads", "text_agents", "thumbnail_jobs", "thumbnails", "trend_reports", "trial_openings", "trial_plans", "trial_reels", "usage_events", "versions", "videos",
];
const SHARED = new Set(["motion_prompts", "reference_library", "sound_libraries", "sound_files"]);
const PASSWORD = "walls-test-2026";
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, secret, opts);

let failed = 0;
let passed = 0;
const check = (ok, what, detail = "") => {
  if (ok) passed++;
  else {
    failed++;
    console.log(`  LEAK  ${what}${detail ? `: ${detail}` : ""}`);
  }
};
const must = async (q, what) => {
  const { data, error } = await q;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

// ---------------------------------------------------------------- two agencies

// WALLS_FIRST: another local agency to stand as the first (default magik).
const first = (await must(service.from("agencies").select("id").eq("slug", process.env.WALLS_FIRST || "magik").single(), "first agency")).id;
await service.from("agencies").upsert({ slug: "walls-test", name: "Walls Test", domains: ["walls.localhost"] }, { onConflict: "slug" });
const second = (await must(service.from("agencies").select("id").eq("slug", "walls-test").single(), "second agency")).id;

async function person(email, role, extra = {}) {
  const { data: list } = await service.auth.admin.listUsers({ perPage: 1000 });
  let user = list.users.find((u) => u.email === email);
  if (!user) user = (await must(service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true }), `create ${email}`)).user;
  await must(service.from("profiles").upsert({ id: user.id, email, role, agency_id: second, ...extra }), `profile ${email}`);
  return user.id;
}
const one = async (table, match, row) => {
  const found = await must(service.from(table).select("id").match(match).limit(1), table);
  return found[0]?.id ?? (await must(service.from(table).insert({ ...match, ...row, agency_id: second }).select("id").single(), `insert ${table}`)).id;
};

await person("admin@walls.test", "admin");
const bClient = await one("clients", { name: "Walls Test Client" }, {});
const bVideo = await one("videos", { title: "Walls test video", client_id: bClient }, {});
await person("client@walls.test", "client", { client_id: bClient });
await one("packs", { name: "Walls pack" }, { price_cents: 100000 }).catch(() => null);
// A lead in each agency, so reading leads has something to leak.
await one("leads", { business: "Walls Test Lead" }, { first_name: "Wall", email: "lead@walls.test" });
if (!(await must(service.from("leads").select("id").eq("agency_id", first).limit(1), "a lead")).length) {
  await must(service.from("leads").insert({ agency_id: first, business: "First agency lead", first_name: "First", email: "lead@first.test" }).select("id"), "insert a lead");
}

// Analytics: a sign-in, a page, a day, a post and a list in each agency (the studio's own pages).
async function analytics(agency, label) {
  const found = await must(service.from("analytics_connections").select("id").eq("agency_id", agency).eq("external_id", "walls").limit(1), "a sign-in");
  const connection = found[0]?.id ?? (await must(service.from("analytics_connections").insert({ agency_id: agency, provider: "meta", external_id: "walls", label, secrets: "walls-keys" }).select("id").single(), "insert a sign-in")).id;
  const pages = await must(service.from("analytics_accounts").select("id").eq("connection_id", connection).limit(1), "a page");
  const account = pages[0]?.id ?? (await must(service.from("analytics_accounts").insert({ connection_id: connection, kind: "instagram", external_id: "walls", name: label, active: true }).select("id").single(), "insert a page")).id;
  await must(service.from("analytics_days").upsert({ account_id: account, day: "2026-01-01", metrics: { views: 1 } }), "a day");
  await must(service.from("analytics_posts").upsert({ account_id: account, external_id: "walls", kind: "reel", posted_at: new Date().toISOString() }, { onConflict: "account_id,external_id" }), "a post");
  await must(service.from("analytics_breakdowns").upsert({ account_id: account, key: "walls", rows: [] }), "a list");
  // The studio's own keys (a Meta app, a Google client), as the Set up guide stores them.
  await must(service.from("phone_lines").upsert({ agency_id: agency, account_sid: "walls", auth_token: "walls-keys" }, { onConflict: "agency_id", ignoreDuplicates: true }), "the studio's phone");
  await must(service.from("analytics_apps").upsert({ agency_id: agency, meta_app_id: "walls", meta_secret: "walls-keys" }, { onConflict: "agency_id", ignoreDuplicates: true }), "the studio's keys");
  return { connection, account };
}
const aPages = await analytics(first, "First agency page");
const bPages = await analytics(second, "Walls page");

// One row of the first agency per kind of thing to aim at.
const aClient = (await must(service.from("clients").select("id, name").eq("agency_id", first).limit(1), "a client"))[0];
const aVideo = (await must(service.from("videos").select("id").eq("agency_id", first).limit(1), "a video"))[0];
const aProfile = (await must(service.from("profiles").select("id").eq("agency_id", first).eq("role", "editor").limit(1), "a profile"))[0];
if (!aClient || !aVideo || !aProfile) throw new Error("The first agency needs at least a client, a video and an editor to test against.");

// A client's inspiration in each agency, so reading it has something to leak.
for (const [agency, client] of [[first, aClient.id], [second, bClient]]) {
  await must(service.from("client_inspirations").upsert({ agency_id: agency, client_id: client, kind: "creator", platform: "instagram", url: "https://www.instagram.com/walls.test/", handle: "walls.test" }, { onConflict: "client_id,kind,url" }), "an inspiration");
}

// What a client answered about a shoot, in each agency: only the managers read it, through the
// server.
const bClientUser = (await must(service.from("profiles").select("id").eq("email", "client@walls.test").single(), "the second client's person")).id;
for (const [agency, client, who] of [[first, aClient.id, aProfile.id], [second, bClient, bClientUser]]) {
  await must(service.from("shoot_ratings").upsert({ agency_id: agency, client_id: client, videographer_id: who, starts_at: "2026-01-05T15:00:00Z", held: false }, { onConflict: "client_id,videographer_id,starts_at", ignoreDuplicates: true }), "a shoot's rating");
}

// The client service in each agency: a call asked for and one written down. The team reads them
// through the server only.
for (const [agency, client] of [[first, aClient.id], [second, bClient]]) {
  if (!(await must(service.from("support_requests").select("id").eq("client_id", client).eq("status", "open"), "a call asked for")).length) await must(service.from("support_requests").insert({ agency_id: agency, client_id: client, source: "client", topic: "other", note: "walls" }), "ask for a call");
  if (!(await must(service.from("support_calls").select("id").eq("client_id", client).limit(1), "a call")).length) await must(service.from("support_calls").insert({ agency_id: agency, client_id: client, outcome: "solved", notes: "walls" }), "write a call");
}

// The contact file (calls written out, emails, Zoho, Outlook) in each agency: keys, tokens and
// words that must never cross.
const firstAdmin = (await must(service.from("profiles").select("id").eq("email", firstEmail).single(), "the first admin")).id;
const secondAdmin = (await must(service.from("profiles").select("id").eq("email", "admin@walls.test").single(), "the second admin")).id;
const fileOf = {};
for (const [agency, admin, tag] of [[first, firstAdmin, "first"], [second, secondAdmin, "walls"]]) {
  const lead = (await must(service.from("leads").select("id").eq("agency_id", agency).limit(1), "a lead"))[0].id;
  await must(service.from("zoho_links").upsert({ agency_id: agency, region: "ca", client_id: `1000.${tag}`, client_secret: "walls-keys", refresh_token: "walls-keys" }, { onConflict: "agency_id", ignoreDuplicates: true }), "a Zoho link");
  await must(service.from("mail_apps").upsert({ agency_id: agency, tenant_id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", client_id: "11111111-2222-4333-8444-555555555555", client_secret: "walls-keys" }, { onConflict: "agency_id", ignoreDuplicates: true }), "a Microsoft app");
  await must(service.from("mail_boxes").upsert({ user_id: admin, agency_id: agency, address: `${tag}@walls.test`, refresh_token: "walls-keys" }, { onConflict: "user_id", ignoreDuplicates: true }), "a mailbox");
  await must(service.from("lead_emails").upsert({ agency_id: agency, lead_id: lead, direction: "in", internet_id: `<walls-${tag}@test>`, from_address: "lead@walls.test", subject: "walls", sent_at: new Date().toISOString() }, { onConflict: "lead_id,internet_id", ignoreDuplicates: true }), "an email");
  const calls = await must(service.from("phone_calls").select("id").eq("agency_id", agency).eq("number", "+15145559876").limit(1), "a call");
  const call = calls[0]?.id ?? (await must(service.from("phone_calls").insert({ agency_id: agency, lead_id: lead, number: "+15145559876" }).select("id").single(), "insert a call")).id;
  await must(service.from("call_lines").upsert({ agency_id: agency, phone_call_id: call, track: "contact", seq: 1, said: "walls" }, { onConflict: "phone_call_id,track,seq", ignoreDuplicates: true }), "a line said");
  fileOf[tag] = { lead, call };
}

// The agents outside the videos, in each agency: the one that texts leads (its switch, who it
// follows) and the one that draws a client's logo (the idea, the ask to the designers).
for (const [agency, client, lead] of [[first, aClient.id, fileOf.first.lead], [second, bClient, fileOf.walls.lead]]) {
  await must(service.from("text_agents").upsert({ agency_id: agency, offer: "walls" }, { onConflict: "agency_id", ignoreDuplicates: true }), "the text agent");
  await must(service.from("text_agent_leads").upsert({ agency_id: agency, lead_id: lead, status: "stopped", why: "manual" }, { onConflict: "lead_id", ignoreDuplicates: true }), "a lead it follows");
  await must(service.from("client_logos").upsert({ agency_id: agency, client_id: client, idea: "walls", status: "failed" }, { onConflict: "client_id", ignoreDuplicates: true }), "a logo's idea");
  if (!(await must(service.from("logo_requests").select("id").eq("client_id", client).eq("status", "open"), "a logo asked for")).length) await must(service.from("logo_requests").insert({ agency_id: agency, client_id: client, note: "walls" }), "ask for a logo");
}
await person("support@walls.test", "support");

// The studio's Stripe account, a client's card and a charge, in each agency: read and written by
// the server only.
const paid = {};
for (const [agency, client, tag] of [[first, aClient.id, "first"], [second, bClient, "walls"]]) {
  await must(service.from("stripe_links").upsert({ agency_id: agency, secret_key: "walls-keys", live: false }, { onConflict: "agency_id", ignoreDuplicates: true }), "a Stripe link");
  await must(service.from("client_cards").upsert({ agency_id: agency, client_id: client, live: false }, { onConflict: "agency_id,client_id,live", ignoreDuplicates: true }), "a card");
  const bills = await must(service.from("invoices").select("id").eq("client_id", client).eq("number", `WALLS-${tag}`).limit(1), "an invoice");
  const invoice = bills[0]?.id ?? (await must(service.from("invoices").insert({ agency_id: agency, client_id: client, number: `WALLS-${tag}`, status: "sent", currency: "CAD", subtotal_cents: 100, total_cents: 100 }).select("id").single(), "insert an invoice")).id;
  if (!(await must(service.from("card_charges").select("id").eq("invoice_id", invoice).limit(1), "a charge")).length) await must(service.from("card_charges").insert({ agency_id: agency, client_id: client, invoice_id: invoice, way: "page", status: "cancelled", amount_cents: 100, currency: "cad", live: false, customer_id: "cus_walls" }), "insert a charge");
  paid[tag] = { invoice };
}

const signIn = async (email, password) => {
  const c = createClient(url, publishable, opts);
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign in ${email}: ${error.message}`);
  return c;
};
const asSecond = await signIn("admin@walls.test", PASSWORD);
const asSecondClient = await signIn("client@walls.test", PASSWORD);
const asSecondSupport = await signIn("support@walls.test", PASSWORD);
const asFirst = await signIn(firstEmail, firstPassword);

// ---------------------------------------------------------------- reads, table by table

async function reads(client, who, own, other) {
  for (const table of TABLES) {
    const { data, error } = await client.from(table).select("agency_id").limit(5000);
    if (error) {
      check(false, `${who} reads ${table}`, error.message);
      continue;
    }
    const foreign = data.filter((r) => r.agency_id !== own && !(SHARED.has(table) && r.agency_id === null));
    check(foreign.length === 0, `${who} reads ${table}`, `${foreign.length} row(s) of another agency`);
    void other;
  }
  check((await client.from("agencies").select("id")).data?.length ? false : true, `${who} reads agencies`);
}
console.log("Reads through each person's own access");
await reads(asSecond, "second agency's admin", second, first);
await reads(asSecondClient, "second agency's client", second, first);
await reads(asSecondSupport, "second agency's client service", second, first);
await reads(asFirst, "first agency's admin", first, second);
// The client service: the studio's clients, and nothing of the videos, the money or the leads.
check(((await asSecondSupport.from("clients").select("id")).data ?? []).some((c) => c.id === bClient), "the client service sees the studio's clients");
for (const table of ["videos", "invoices", "contracts", "leads", "lead_calls", "scripts", "footage", "versions", "comments", "brand_questionnaires", "client_invites"]) {
  check(((await asSecondSupport.from(table).select("agency_id")).data ?? []).length === 0, `the client service reads ${table}`);
}
await asSecondSupport.from("clients").update({ name: "renamed by support" }).eq("id", bClient);
check((await must(service.from("clients").select("name").eq("id", bClient).single(), "reread")).name === "Walls Test Client", "the client service renames a client");
await asSecondSupport.from("profiles").update({ role: "admin" }).eq("email", "support@walls.test");
check((await must(service.from("profiles").select("role").eq("email", "support@walls.test").single(), "reread")).role === "support", "the client service makes itself a manager");
check(((await asSecond.from("clients").select("id")).data ?? []).some((c) => c.id === bClient), "second agency's admin sees their own client");
check(((await asFirst.from("clients").select("id")).data ?? []).some((c) => c.id === aClient.id), "first agency's admin sees their own client");
for (const [table, id] of [["clients", aClient.id], ["videos", aVideo.id], ["profiles", aProfile.id], ["analytics_accounts", aPages.account]]) {
  check(((await asSecond.from(table).select("id").eq("id", id)).data ?? []).length === 0, `second agency's admin opens a ${table} row of the first by its id`);
}

// The sign-ins hold Meta's and Google's keys: nobody signed in reads them, their own included.
check(((await asSecond.from("analytics_connections").select("id")).data ?? []).length === 0, "a signed-in manager reads the sign-ins and their keys");
check(((await asFirst.from("analytics_connections").select("id")).data ?? []).length === 0, "the first agency's manager reads the sign-ins and their keys");
check(((await asSecond.from("analytics_apps").select("agency_id")).data ?? []).length === 0, "a signed-in manager reads the studio's Meta and Google keys");
check(((await asSecond.from("phone_lines").select("agency_id")).data ?? []).length === 0, "a signed-in manager reads the studio's phone keys");
check(((await asSecond.from("phone_lines").update({ forward_to: "+15145550100" }).eq("agency_id", second).select("agency_id")).data ?? []).length === 0, "a signed-in manager writes the studio's phone line directly");
check(((await asSecond.from("phone_calls").select("id")).data ?? []).length === 0, "a signed-in person reads the calls directly");
// The contact file's keys, tokens, emails and words: read and written by the server only.
for (const [who, c] of [["manager", asSecond], ["client", asSecondClient]]) {
  check(((await c.from("shoot_ratings").select("id")).data ?? []).length === 0, `a signed-in ${who} reads the shoots' ratings directly`);
  const planted = await c.from("shoot_ratings").insert({ client_id: bClient, videographer_id: bClientUser, starts_at: "2026-01-06T15:00:00Z", held: false }).select("id");
  check(!!planted.error && !planted.data?.length, `a signed-in ${who} writes a shoot's rating directly`);
}
// The client service: what the team wrote about a client is never read, or written, from outside.
for (const [who, c] of [["manager", asSecond], ["client", asSecondClient]]) {
  for (const [table, row] of [["support_requests", { client_id: bClient, status: "done", closed_at: new Date().toISOString() }], ["support_calls", { client_id: bClient, outcome: "solved" }]]) {
    check(((await c.from(table).select("id")).data ?? []).length === 0, `a signed-in ${who} reads ${table} directly`);
    const planted = await c.from(table).insert(row).select("id");
    check(!!planted.error && !planted.data?.length, `a signed-in ${who} writes ${table} directly`);
    check(((await c.from(table).update({ client_id: bClient }).eq("client_id", bClient).select("id")).data ?? []).length === 0, `a signed-in ${who} changes ${table} directly`);
  }
}
// The text agent and the logo agent: read and written by the server only.
for (const [who, c] of [["manager", asSecond], ["client", asSecondClient], ["client service", asSecondSupport]]) {
  for (const [table, row] of [["text_agents", { agency_id: second, active: true }], ["text_agent_leads", { lead_id: fileOf.walls.lead }], ["client_logos", { client_id: bClient, idea: "planted" }], ["logo_requests", { client_id: bClient, status: "done", closed_at: new Date().toISOString() }]]) {
    check(((await c.from(table).select("agency_id")).data ?? []).length === 0, `a signed-in ${who} reads ${table} directly`);
    check(!!(await c.from(table).insert(row).select("agency_id")).error, `a signed-in ${who} writes ${table} directly`);
    check(((await c.from(table).update({ agency_id: second }).eq("agency_id", second).select("agency_id")).data ?? []).length === 0, `a signed-in ${who} changes ${table} directly`);
  }
}
// The cards and the money: nobody signed in reads a key or a card, says an invoice was paid, or
// starts a charge without the server.
for (const [who, c] of [["manager", asSecond], ["client", asSecondClient], ["client service", asSecondSupport], ["manager of the first agency", asFirst]]) {
  const own = c === asFirst ? { agency: first, client: aClient.id, invoice: paid.first.invoice } : { agency: second, client: bClient, invoice: paid.walls.invoice };
  for (const [table, row, change] of [
    ["stripe_links", { agency_id: own.agency, secret_key: "planted", live: true }, { secret_key: "planted" }],
    ["client_cards", { client_id: own.client, live: true, customer_id: "cus_planted" }, { customer_id: "cus_planted" }],
    ["card_charges", { client_id: own.client, invoice_id: own.invoice, way: "page", status: "paid", amount_cents: 100, currency: "cad", live: true, customer_id: "cus_planted" }, { status: "paid" }],
  ]) {
    check(((await c.from(table).select("agency_id")).data ?? []).length === 0, `a signed-in ${who} reads ${table} directly`);
    check(!!(await c.from(table).insert(row).select("agency_id")).error, `a signed-in ${who} writes ${table} directly`);
    check(((await c.from(table).update(change).eq("agency_id", own.agency).select("agency_id")).data ?? []).length === 0, `a signed-in ${who} changes ${table} directly`);
  }
}
await asSecondClient.from("invoices").update({ status: "paid" }).eq("id", paid.walls.invoice);
check((await must(service.from("invoices").select("status").eq("id", paid.walls.invoice).single(), "reread")).status === "sent", "a client marks their own invoice paid");
for (const table of ["zoho_links", "mail_apps", "mail_boxes", "lead_emails", "call_lines"]) {
  check(((await asSecond.from(table).select("agency_id")).data ?? []).length === 0, `a signed-in manager reads ${table} directly`);
  check(((await asFirst.from(table).select("agency_id")).data ?? []).length === 0, `the first agency's manager reads ${table} directly`);
}
check(((await asSecond.from("zoho_links").update({ client_id: "1000.planted" }).eq("agency_id", second).select("agency_id")).data ?? []).length === 0, "a signed-in manager writes the studio's Zoho keys directly");
{
  // An email or a line said can't be tied to another agency's contact or call.
  const email = await service.from("lead_emails").insert({ agency_id: second, lead_id: fileOf.first.lead, direction: "in", internet_id: "<planted@test>", sent_at: new Date().toISOString() }).select("id");
  check(!!email.error, "an email of one agency is tied to another agency's contact", email.error ? "" : "the row was written");
  const line = await service.from("call_lines").insert({ agency_id: second, phone_call_id: fileOf.first.call, track: "seller", seq: 99, said: "planted" }).select("id");
  check(!!line.error, "a line said of one agency is tied to another agency's call", line.error ? "" : "the row was written");
}
// The leads of Meta's lead ads (CRM > Meta ads): read and written by the server only.
for (const table of ["meta_leads", "lead_sources", "lead_ads", "lead_ad_months"]) check(((await asSecond.from(table).select("agency_id")).data ?? []).length === 0, `a signed-in manager reads ${table} directly`);
check(((await asSecond.from("lead_ads").insert({ ad_id: "planted", agency_id: second }).select("agency_id")).data ?? []).length === 0, "a signed-in manager writes lead_ads directly");
{
  // A form's answers can't be tied to another agency's contact.
  const { data: theirs } = await service.from("leads").insert({ agency_id: first, first_name: "Walls", business: "Walls", email: "walls-lead@exemple.ca" }).select("id").single();
  const planted = await service.from("meta_leads").insert({ agency_id: second, lead_id: theirs.id, external_id: "999000111", page_id: "1", created_at: new Date().toISOString() }).select("id");
  check(!!planted.error, "a Meta lead of one agency is tied to another agency's contact", planted.error ? "" : "the row was written");
  await service.from("leads").delete().eq("id", theirs.id);
}
check(((await asSecond.from("analytics_apps").upsert({ agency_id: second, meta_app_id: "planted" }).select("agency_id")).data ?? []).length === 0, "a signed-in manager writes the studio's keys directly");
check(((await asSecond.from("analytics_accounts").select("id")).data ?? []).some((a) => a.id === bPages.account), "second agency's admin sees their own page");
check(((await asSecondClient.from("analytics_accounts").select("id")).data ?? []).length === 0, "a client reads the studio's own pages");
check(((await asSecondClient.from("analytics_days").select("day")).data ?? []).length === 0, "a client reads the studio's own numbers");
{
  // A client keeps their own inspiration, and only theirs.
  const mine = await asSecondClient.from("client_inspirations").insert({ client_id: bClient, kind: "video", platform: "tiktok", url: "https://www.tiktok.com/@walls/video/1234567" }).select("id").single();
  check(!mine.error && !!mine.data, "a client adds to their own inspiration", mine.error?.message);
  if (mine.data) await service.from("client_inspirations").delete().eq("id", mine.data.id);
  check(((await asSecondClient.from("client_inspirations").select("client_id")).data ?? []).every((r) => r.client_id === bClient), "a client reads only their own inspiration");
}

// ---------------------------------------------------------------- writes aimed across

console.log("Writes aimed at the other agency");
const before = aClient.name;
await asSecond.from("clients").update({ name: "taken over" }).eq("id", aClient.id);
check((await must(service.from("clients").select("name").eq("id", aClient.id).single(), "reread")).name === before, "second agency's admin renames a client of the first");
await asSecond.from("videos").delete().eq("id", aVideo.id);
check(!!(await must(service.from("videos").select("id").eq("id", aVideo.id), "reread")).length, "second agency's admin deletes a video of the first");
for (const [what, table, row] of [
  ["a video under the first agency's client", "videos", { title: "planted", client_id: aClient.id }],
  ["a shoot on the first agency's video", "shoots", { video_id: aVideo.id, starts_at: new Date().toISOString() }],
  ["a video stamped with the first agency", "videos", { title: "planted", client_id: bClient, agency_id: first }],
  ["an own video assigned to the first agency's editor", "videos", { title: "planted", client_id: bClient, editor_id: aProfile.id }],
  ["a day of numbers on the first agency's page", "analytics_days", { account_id: aPages.account, day: "2026-01-02", metrics: {} }],
  ["a day of numbers on their own page (only the server writes them)", "analytics_days", { account_id: bPages.account, day: "2026-01-02", metrics: {} }],
  ["a page under their own sign-in (only the server does)", "analytics_accounts", { connection_id: bPages.connection, kind: "instagram", external_id: "planted", name: "planted" }],
  ["a favorite creator on the first agency's client", "client_inspirations", { client_id: aClient.id, kind: "creator", platform: "instagram", url: "https://www.instagram.com/planted/" }],
]) {
  const { data, error } = await asSecond.from(table).insert(row).select("id");
  check(!!error && !data?.length, `second agency's admin inserts ${what}`);
  if (data?.length) await service.from(table).delete().eq("id", data[0].id);
}

// ---------------------------------------------------------------- the database's own guard (server writes)

console.log("Rows that point into another agency, written by the server");
for (const [what, table, row] of [
  ["a video of the second agency under the first's client", "videos", { title: "planted", client_id: aClient.id, agency_id: second }],
  ["a comment-like child (shoot) of the second agency on the first's video", "shoots", { video_id: aVideo.id, starts_at: new Date().toISOString(), agency_id: second }],
  ["a notification of the second agency for the first's person", "notifications", { user_id: aProfile.id, kind: "test", title: "planted", agency_id: second }],
  ["a second-agency video with the first's editor", "videos", { title: "planted", client_id: bClient, editor_id: aProfile.id }],
  ["a page of the second agency under the first's sign-in", "analytics_accounts", { connection_id: aPages.connection, kind: "instagram", external_id: "planted", name: "planted", agency_id: second }],
  ["a day of the second agency on the first's page", "analytics_days", { account_id: aPages.account, day: "2026-01-03", metrics: {}, agency_id: second }],
  ["a sign-in of the second agency for the first's client", "analytics_connections", { provider: "meta", external_id: "planted", client_id: aClient.id, agency_id: second }],
  ["a shoot's rating of the second agency on the first's videographer", "shoot_ratings", { client_id: bClient, videographer_id: aProfile.id, starts_at: "2026-01-07T15:00:00Z", held: false, agency_id: second }],
  ["a call asked for in the second agency by the first's client", "support_requests", { client_id: aClient.id, status: "done", closed_at: new Date().toISOString(), agency_id: second }],
  ["a call of the second agency with the first's client", "support_calls", { client_id: aClient.id, outcome: "solved", agency_id: second }],
  ["a phone call of the second agency with the first's client", "phone_calls", { client_id: aClient.id, number: "+15145559877", agency_id: second }],
  ["a lead followed by the second agency's text agent, of the first", "text_agent_leads", { lead_id: fileOf.first.lead, agency_id: second }],
  ["a logo of the second agency for the first's client", "client_logos", { client_id: aClient.id, idea: "planted", agency_id: second }],
  ["a logo asked for in the second agency by the first's client", "logo_requests", { client_id: aClient.id, status: "done", closed_at: new Date().toISOString(), agency_id: second }],
  ["a card of the second agency for the first's client", "client_cards", { client_id: aClient.id, live: true, agency_id: second }],
  ["a charge of the second agency on the first's invoice", "card_charges", { client_id: bClient, invoice_id: paid.first.invoice, way: "page", status: "cancelled", amount_cents: 100, currency: "cad", live: false, customer_id: "cus_planted", agency_id: second }],
  ["a charge of the second agency for the first's client", "card_charges", { client_id: aClient.id, invoice_id: paid.walls.invoice, way: "page", status: "cancelled", amount_cents: 100, currency: "cad", live: false, customer_id: "cus_planted", agency_id: second }],
  ["an inspiration of the second agency on the first's client", "client_inspirations", { client_id: aClient.id, kind: "creator", platform: "instagram", url: "https://www.instagram.com/planted/", agency_id: second }],
]) {
  const { data, error } = await service.from(table).insert(row).select("*");
  check(!!error && !data?.length, `the server writes ${what}`);
  // Two tables have no id: their one row per lead, or per client.
  const key = ["id", "lead_id", "client_id"].find((k) => data?.[0]?.[k]);
  if (key) await service.from(table).delete().eq(key, data[0][key]).eq("agency_id", second);
}
{
  // A child with no agency given takes its parent's.
  const { data } = await service.from("shoots").insert({ video_id: bVideo, starts_at: new Date().toISOString() }).select("id, agency_id").single();
  check(data?.agency_id === second, "a new shoot takes its video's agency");
  if (data) {
    await service.from("shoots").update({ agency_id: first }).eq("id", data.id);
    check((await must(service.from("shoots").select("agency_id").eq("id", data.id).single(), "reread")).agency_id === second, "a row can be moved to another agency");
    const moved = await service.from("shoots").update({ video_id: aVideo.id }).eq("id", data.id).select("id");
    check(!!moved.error, "a shoot can be re-pointed to another agency's video");
    await service.from("shoots").delete().eq("id", data.id);
  }
}

// ---------------------------------------------------------------- files

console.log("Storage");
const file = new Blob(["x"], { type: "image/png" });
for (const [bucket, id, what] of [["brand", aClient.id, "client"], ["footage", aVideo.id, "video"], ["versions", aVideo.id, "video"]]) {
  const path = `${id}/walls-test-${Date.now()}.png`;
  const { error } = await asSecond.storage.from(bucket).upload(path, file);
  check(!!error, `second agency's admin uploads to ${bucket} under the first agency's ${what}`);
  if (!error) await service.storage.from(bucket).remove([path]);
}
{
  const path = `${bClient}/walls-test-${Date.now()}.png`;
  const { error } = await asSecond.storage.from("brand").upload(path, file);
  check(!error, "second agency's admin uploads under their own client", error?.message);
  await service.storage.from("brand").remove([path]);
}
{
  // The pictures of posts: only the server reads and writes them.
  const path = `${first}/walls-test/${Date.now()}.png`;
  check(!!(await asSecond.storage.from("posts").upload(path, file)).error, "second agency's admin uploads a post's picture under the first agency");
  await must(service.storage.from("posts").upload(path, file), "a post's picture");
  check(!!(await asSecond.storage.from("posts").download(path)).error, "second agency's admin reads a post's picture of the first agency");
  check(!!(await asSecond.storage.from("posts").createSignedUrl(path, 60)).error, "second agency's admin signs a link to a post's picture of the first agency");
  check(!((await asSecond.storage.from("posts").list(`${first}/walls-test`)).data ?? []).length, "second agency's admin lists the first agency's pictures");
  await service.storage.from("posts").remove([path]);
}
{
  // The copies of the calls: only the server reads and writes them, for whoever may hear them.
  const path = `${first}/walls-test-${Date.now()}.mp3`;
  const sound = new Blob(["x"], { type: "audio/mpeg" });
  check(!!(await asSecond.storage.from("calls").upload(path, sound)).error, "second agency's admin uploads a call under the first agency");
  await must(service.storage.from("calls").upload(path, sound), "a call's copy");
  for (const [who, c] of [["second agency's admin", asSecond], ["the first agency's own admin, without the server,", asFirst]]) {
    check(!!(await c.storage.from("calls").download(path)).error, `${who} hears a call of the first agency`);
    check(!!(await c.storage.from("calls").createSignedUrl(path, 60)).error, `${who} signs a link to a call of the first agency`);
    check(!((await c.storage.from("calls").list(first)).data ?? []).length, `${who} lists the first agency's calls`);
  }
  await service.storage.from("calls").remove([path]);
}
{
  // A client's profile picture, in the same bucket: a studio can't put one on, or read, another's.
  const path = `${first}/clients/${aClient.id}-walls-test`;
  check(!!(await asSecond.storage.from("posts").upload(path, file)).error, "second agency's admin uploads a client's picture under the first agency");
  await must(service.storage.from("posts").upload(path, file), "a client's picture");
  check(!!(await asSecond.storage.from("posts").createSignedUrl(path, 60)).error, "second agency's admin signs a link to a client's picture of the first agency");
  check(!!(await asFirst.storage.from("posts").createSignedUrl(path, 60)).error, "a signed-in person signs a link to a client's picture without the server");
  await service.storage.from("posts").remove([path]);
  await asSecond.from("clients").update({ picture_handle: "taken.over", picture_asked_at: new Date().toISOString() }).eq("id", aClient.id);
  check((await must(service.from("clients").select("picture_handle").eq("id", aClient.id).single(), "reread")).picture_handle !== "taken.over", "second agency's admin changes the picture of a client of the first");
}

// ---------------------------------------------------------------- franchises

// What a franchise owes and the hand-over of a client: the server only. A client handed over takes
// their whole folder, what was sold to them stays, and coming back undoes it.
console.log("Franchises");
{
  // Every table that hangs from a client: it moves with them (public.move_client), or it stays. A
  // new one is in neither list, and stops here until someone decides. (Of the notifications, the
  // client's own follow them and the team's stay.)
  const MOVES = new Set(["agent_runs", "analytics_accounts", "analytics_breakdowns", "analytics_connections", "analytics_days", "analytics_posts", "brand_kits", "brand_questionnaires", "brand_strategies", "calendar_attendees", "calendar_events", "calendar_google_items", "client_inspirations", "client_logos", "clip_projects", "clip_sources", "clips", "comments", "edit_jobs", "film_sessions", "film_takes", "footage", "logo_requests", "onboardings", "profiles", "reference_videos", "script_revisions", "scripts", "shoots", "support_calls", "support_requests", "thumbnail_jobs", "thumbnails", "trend_reports", "trial_openings", "trial_plans", "trial_reels", "versions", "videos"]);
  const STAYS = new Set(["card_charges", "client_cards", "client_invites", "client_team", "contracts", "credit_ledger", "franchise_lines", "franchise_statements", "funnel_contacts", "invoices", "lead_ads", "lead_sources", "leads", "meta_leads", "motion_prompts", "notifications", "phone_calls", "reference_library", "referrals", "shoot_ratings", "usage_events"]);
  const { definitions } = await (await fetch(`${url}/rest/v1/`, { headers: { apikey: secret, authorization: `Bearer ${secret}` } })).json();
  for (const [table, { properties }] of Object.entries(definitions)) {
    if (!properties.agency_id || table === "clients") continue;
    const from = Object.values(properties).flatMap((p) => p.description?.match(/<fk table='(clients|videos|versions|film_sessions|analytics_accounts|analytics_connections|calendar_events)'/)?.[1] ?? []);
    if (from.length) check(MOVES.has(table) || STAYS.has(table), `${table} hangs from ${[...new Set(from)].join(", ")}`, "decide in move_client whether it moves with a client, then list it here");
  }

  for (const [who, c] of [["second agency's admin", asSecond], ["first agency's admin", asFirst], ["second agency's client", asSecondClient]]) {
    for (const table of ["franchises", "franchise_statements", "franchise_lines"]) check(!!(await c.from(table).select("*").limit(1)).error, `${who} reads ${table}`);
    check(!!(await c.from("franchises").insert({ agency_id: second, share: 0 })).error, `${who} makes a franchise`);
    check(!!(await c.from("franchise_statements").update({ paid_at: new Date().toISOString() }).eq("agency_id", second)).error, `${who} says a statement was paid`);
    check(!!(await c.rpc("move_client", { p_client: aClient.id, p_to: second })).error, `${who} moves a client`);
    check(!!(await c.rpc("close_franchise_month", { p_agency: second, p_month: "2026-01-01" })).error, `${who} closes a month`);
    check(!!(await c.rpc("franchise_figures", { p_agencies: [first, second] })).error, `${who} reads a franchise's figures`);
    check(!!(await c.rpc("last_seen", { p_agencies: [first, second] })).error, `${who} reads who was in last`);
  }
  await asSecond.from("clients").update({ from_agency_id: first }).eq("id", bClient);
  check((await must(service.from("clients").select("from_agency_id").eq("id", bClient).single(), "reread")).from_agency_id === null, "a manager says a client was given by the first agency");

  const magik = (await must(service.from("agencies").select("id").eq("slug", "magik").single(), "magik")).id;
  const before = await must(service.from("franchises").select("agency_id").eq("agency_id", second), "a franchise");
  if (first === magik && !before.length) {
    const row = async (table, values) => (await must(service.from(table).insert(values).select("*").single(), `insert ${table}`));
    const client = (await row("clients", { agency_id: first, name: "Walls Moving Client" })).id;
    check(!!(await service.rpc("move_client", { p_client: client, p_to: second })).error, "a client moves to an agency that isn't a franchise");
    await must(service.from("franchises").insert({ agency_id: second, share: 30, status: "active", starts_on: "2026-01-01", launched_at: new Date().toISOString() }), "a franchise");
    const email = `moving-${Date.now()}@walls.test`;
    const who = (await must(service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true }), "a person")).user.id;
    await must(service.from("profiles").upsert({ id: who, email, role: "client", agency_id: first, client_id: client }), "their profile");
    const video = (await row("videos", { agency_id: first, client_id: client, title: "Walls moving video" })).id;
    const version = (await row("versions", { agency_id: first, video_id: video, number: 1 }).catch(() => null))?.id;
    await row("scripts", { agency_id: first, video_id: video }).catch(() => null);
    await row("client_inspirations", { agency_id: first, client_id: client, kind: "creator", url: "https://example.test/walls" }).catch(() => null);
    const bill = (await row("invoices", { agency_id: first, client_id: client, number: `WALLS-move-${Date.now()}`, status: "sent", currency: "CAD", subtotal_cents: 100, total_cents: 100 })).id;
    const asMoving = await signIn(email, PASSWORD);

    const mine = async (c, table, id) => ((await c.from(table).select("id").eq("id", id)).data ?? []).length === 1;
    await must(service.rpc("move_client", { p_client: client, p_to: second }), "hand a client over");
    for (const [table, id] of [["clients", client], ["profiles", who], ["videos", video], ...(version ? [["versions", version]] : [])]) {
      check(await mine(asSecond, table, id), `the franchise doesn't see the ${table} of a client it was given`);
      check(!(await mine(asFirst, table, id)), `the first agency's admin still reads the ${table} of a client handed over`);
      check((await must(service.from(table).select("agency_id").eq("id", id).single(), "reread")).agency_id === second, `${table} stayed behind`);
    }
    for (const table of MOVES) {
      const key = definitions[table]?.properties.client_id ? ["client_id", client] : definitions[table]?.properties.video_id ? ["video_id", video] : null;
      if (key) check(!(await must(service.from(table).select("agency_id").eq(...key).neq("agency_id", second), `reread ${table}`)).length, `${table} stayed behind`);
    }
    await asSecond.from("clients").update({ from_agency_id: null, given_at: null }).eq("id", client);
    check((await must(service.from("clients").select("from_agency_id").eq("id", client).single(), "reread")).from_agency_id === first, "a franchise's manager erases who gave them a client");
    check(await mine(asFirst, "invoices", bill), "the first agency lost its invoice with the client");
    check(!(await mine(asSecond, "invoices", bill)), "the franchise reads the first agency's invoice");
    check(await mine(asMoving, "videos", video), "the client handed over lost their videos");
    check(!((await asMoving.from("packs").select("agency_id")).data ?? []).some((p) => p.agency_id !== second), "the client handed over reads the packs of the agency they left");
    check(!!(await service.from("clients").delete().eq("id", client)).error, "deleting the client deletes another agency's invoice");

    await must(service.rpc("move_client", { p_client: client, p_to: first }), "take the client back");
    check(await mine(asFirst, "videos", video), "the first agency doesn't see the videos of a client it took back");
    check(!(await mine(asSecond, "videos", video)), "the franchise still reads the videos of a client taken back");
    await service.auth.admin.deleteUser(who);
    await must(service.from("clients").delete().eq("id", client), "delete the moved client");
    await must(service.from("franchises").delete().eq("agency_id", second), "delete the franchise");
  } else console.log("  (the hand-over is only tried from magik, to an agency that isn't a franchise yet)");
}

// ---------------------------------------------------------------- numbering

console.log("One of each, per agency");
const n1 = await service.rpc("take_invoice_number", { agency: second });
check(!n1.error && /^WAL-/.test(n1.data ?? ""), "the second agency numbers its own invoices", n1.error?.message ?? String(n1.data));
check((await asSecond.rpc("take_invoice_number", { agency: first })).error != null, "a signed-in person takes an invoice number of another agency");
check((await asSecond.rpc("claim_agent_run", {})).error != null, "a signed-in person claims an agent run");

console.log(failed ? `\n${failed} leak(s), ${passed} checks passed.` : `\nNo leaks: ${passed} checks passed.`);
process.exit(failed ? 1 : 0);
