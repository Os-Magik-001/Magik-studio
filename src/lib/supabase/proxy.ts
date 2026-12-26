import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// /join/<token> is the link a seller sends a new client: it opens before they have an account.
// /api/agents/work is the agents' worker, called by the app itself with its own signed token;
// /api/agents/due is their timer.
// /api/calendar/<token>.ics is a person's calendar feed, fetched by Google or Apple Calendar.
// /r/<code> is someone's referral page, for the people they refer.
// /plan is the studio's quiz for new leads: anyone with the link answers it.
// /api/connect/<provider>/callback is where Meta and Google send a person back after they
// connect their pages; it may arrive at another studio's address, which passes it on.
// /api/analytics/sync reads the pages' numbers, called by the app itself or by the daily timer.
// /book/<name> is a seller's booking link: anyone with it picks a time for a call.
// /api/crm/leads reads the new leads of the Meta ads on a timer, which carries its own secret.
// /api/pay/hook is where Stripe says how a payment went, signed; /api/pay/due is the payments' timer.
// /api/trials/run is the trial reels' timer.
// /api/phone/<step> is where the phone provider asks what to do with a call; it signs each one.
// /api/franchises/hello says which studio an address opens (proved, not told); /api/franchises/close
// is the franchises' monthly timer.
const PUBLIC_PATHS = ["/manifest.webmanifest", "/login", "/auth", "/join", "/api/agents/work", "/api/agents/due", "/api/calendar/", "/r/", "/plan", "/book/", "/api/connect/", "/api/analytics/sync", "/api/crm/leads", "/api/phone/", "/api/pay/hook", "/api/pay/due", "/api/trials/run", "/api/franchises/"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();

  const path = request.nextUrl.pathname;
  if (!data?.claims && !PUBLIC_PATHS.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
