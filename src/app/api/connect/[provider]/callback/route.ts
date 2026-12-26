import { NextResponse, after, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { siteOrigin } from "@/lib/invites";
import { agencyDb } from "@/lib/supabase/agency";
import { appKeys } from "@/lib/analytics/apps";
import { answerUrl, canManage, ownAddress, resolveScope, saveConnection, syncSoon, type ConnectState } from "@/lib/analytics/connect";
import { googleDiscover, googleExchange } from "@/lib/analytics/google";
import { canPublish, metaExchange } from "@/lib/analytics/meta";
import { ProviderError } from "@/lib/analytics/http";
import { readState } from "@/lib/analytics/secrets";
import { getBrand } from "@/lib/brand-server";
import { CalendarProblem, connectCalendar, schedulePush } from "@/lib/google-calendar";
import { COSTS_NEED, canReadLeads, saveLeadSignIn, syncLeads } from "@/lib/crm/meta-leads";
import type { Viewer } from "@/lib/auth";

// The studio's manager connecting Meta for the leads of its lead ads (CRM > Meta ads). The
// outcome is told there (?connect=...).
async function leadsAnswer(state: ConnectState, viewer: Viewer, here: string, query: URLSearchParams) {
  const back = (result: string, more = "") => NextResponse.redirect(`${here}/crm/ads?connect=${result}${more}`);
  if (viewer.id !== state.u || viewer.agencyId !== state.a || viewer.role !== "admin") return back("failed");
  const code = query.get("code");
  const error = query.get("error") ?? query.get("error_code");
  if (error && error !== "access_denied") {
    console.error("[crm] meta leads connect", error.slice(0, 80), (query.get("error_description") ?? query.get("error_message") ?? "").slice(0, 300));
    return back("failed");
  }
  if (error || !code) return back("cancelled");
  try {
    const app = (await appKeys(viewer.agencyId)).meta;
    if (!app) return back("not-ready");
    const signed = await metaExchange(app, code, answerUrl(here, "meta", app.own));
    const { pages, toPick } = await saveLeadSignIn(await agencyDb(), signed, viewer.id);
    // What Meta held back: the leads themselves, or only what the ads cost.
    const missed = [...(canReadLeads(signed.scopes) ? [] : ["leads"]), ...(signed.scopes.includes(COSTS_NEED) ? [] : ["costs"])];
    const more = missed.length ? `&missed=${missed.join(",")}` : "";
    if (!pages) return back("empty", more);
    // The first leads are read now.
    const agency = viewer.agencyId;
    after(() => syncLeads(agency, { costs: true }).catch((e) => console.error("[crm] meta leads first reading", e)));
    return back(toPick ? "pick" : "done", more);
  } catch (e) {
    if (!(e instanceof ProviderError)) console.error("[crm] meta leads connect", e);
    return back(e instanceof ProviderError && e.status === 403 ? "refused" : "failed");
  }
}

// A person connecting their own Google Calendar (Settings > Calendar, or the Calendar app). The
// outcome is told where they came from (?google=...).
async function calendarAnswer(state: ConnectState, viewer: Viewer, here: string, query: URLSearchParams) {
  const page = state.b === "/calendar" ? "/calendar" : "/account/calendar";
  const back = (result: string) => NextResponse.redirect(`${here}${page}?google=${result}`);
  if (viewer.id !== state.u || viewer.agencyId !== state.a) return back("failed");
  const code = query.get("code");
  if (query.get("error") === "access_denied" || (!code && !query.get("error"))) return back("cancelled");
  if (!code) return back("failed");
  const app = (await appKeys(viewer.agencyId)).google;
  if (!app) return back("not-ready");
  try {
    await connectCalendar(viewer.agencyId, viewer.id, app, code, answerUrl(here, "google", app.own), (await getBrand()).product);
  } catch (e) {
    if (!(e instanceof CalendarProblem)) console.error("[calendar] connect", e);
    return back(e instanceof CalendarProblem ? e.code : "failed");
  }
  // The first copy, once the person is back.
  schedulePush(viewer.agencyId, [viewer.id]);
  return back("done");
}

export const maxDuration = 60;

// Step two of connecting pages: Meta or Google sends the person back here with a one-time code.
// It is traded for lasting read access, the pages behind the sign-in are listed and saved, and
// the first reading starts. The outcome is told on the Pages screen (?connect=...).
export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const here = await siteOrigin();
  const query = request.nextUrl.searchParams;
  const state = readState<ConnectState>(query.get("state"));
  if (!state || state.p !== provider) return NextResponse.redirect(`${here}/analytics/pages?connect=failed`);

  // Answers may arrive at the one address registered with the provider: pass this one on to
  // the studio's own address, where the person is signed in.
  if (state.o !== here) {
    if (!(await ownAddress(state.a, state.o))) return NextResponse.redirect(`${here}/analytics/pages?connect=failed`);
    return NextResponse.redirect(`${state.o}/api/connect/${provider}/callback?${query}`);
  }

  const viewer = await getViewer();
  if (state.k === "calendar") return calendarAnswer(state, viewer, here, query);
  if (state.k === "leads") return leadsAnswer(state, viewer, here, query);
  // For trial reels, the team goes back there; a client to their pages.
  const publish = state.k === "publish";
  const page = publish && viewer.role !== "client" ? "/trials/connect" : "/analytics/pages";
  const back = (result: string, more = "") => NextResponse.redirect(`${here}${page}?for=${state.c ?? "studio"}&connect=${result}${more}`);
  // The answer must come back to the person who asked, signed in at the same studio.
  if (viewer.id !== state.u || viewer.agencyId !== state.a) return back("failed");
  const scope = await resolveScope(viewer, state.c ?? "studio");
  if (!scope || !canManage(viewer, scope)) return back("failed");
  const code = query.get("code");
  // "access_denied" is the person saying no. Any other error is the provider refusing the
  // sign-in (Meta has sent some of those as error_code): that isn't a cancellation.
  const error = query.get("error") ?? query.get("error_code");
  if (error && error !== "access_denied") {
    console.error("[analytics] connect", provider, error.slice(0, 80), (query.get("error_description") ?? query.get("error_message") ?? "").slice(0, 300));
    return back("failed", `&from=${provider}`);
  }
  if (error || !code) return back("cancelled");

  try {
    const keys = await appKeys(viewer.agencyId);
    const app = provider === "google" ? keys.google : keys.meta;
    if (!app) return back("not-ready");
    const answer = answerUrl(here, provider, app.own);
    const db = await agencyDb();
    let toPick = false;
    let missed: string[] = [];
    let count = 0;
    if (provider === "google") {
      const signed = await googleExchange(keys.google!, code, answer);
      const { found, missed: skipped } = await googleDiscover(signed.access, signed.scopes);
      ({ toPick } = await saveConnection(db, scope, "google", signed, found, viewer.id, state.z));
      missed = skipped;
      count = found.length;
    } else {
      const signed = await metaExchange(keys.meta!, code, answer);
      ({ toPick } = await saveConnection(db, scope, "meta", signed, signed.found, viewer.id, state.z));
      missed = signed.missed;
      count = signed.found.length;
      if (publish && page === "/trials/connect") {
        syncSoon(here, viewer.agencyId, scope.clientId, 10 * 60_000);
        if (!signed.found.some((f) => f.kind === "instagram")) return back("empty");
        return back(canPublish(signed.scopes) ? (toPick ? "pick" : "done") : "missing");
      }
    }
    // The new pages are read now; those read in the last ten minutes are left alone.
    syncSoon(here, viewer.agencyId, scope.clientId, 10 * 60_000);
    const more = `&from=${provider}${missed.length ? `&missed=${encodeURIComponent(missed.join(","))}` : ""}`;
    if (!count) return back("empty", more);
    // Nothing to choose: straight to the numbers.
    if (!toPick && !missed.length) return NextResponse.redirect(`${here}/analytics?for=${state.c ?? "studio"}&connect=done`);
    return back("done", more);
  } catch (e) {
    if (!(e instanceof ProviderError)) console.error("[analytics] connect", provider, e);
    return back(e instanceof ProviderError && e.status === 403 ? "refused" : "failed", `&from=${provider}`);
  }
}
