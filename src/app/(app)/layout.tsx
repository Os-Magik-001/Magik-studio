import { Suspense } from "react";
import { redirect } from "next/navigation";
import { appsFor } from "@/lib/apps";
import { displayName, getViewer } from "@/lib/auth";
import { getAgency } from "@/lib/brand-server";
import { clientFaces } from "@/lib/client-pictures";
import { setupPending } from "@/lib/setup";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL } from "@/lib/workflow";
import { Desktop } from "@/components/desktop/desktop";
import { HomeDashboard } from "@/components/home/dashboard";
import { Wallpaper } from "@/components/shell/wallpaper";
import { RateShoot } from "@/components/shoots/rate";
import { CallPulse } from "@/components/call-pulse";
import { bookingOpen } from "@/lib/shoots/booking";
import { pendingRatings } from "@/lib/shoots/rating-data";
import { agencyDb } from "@/lib/supabase/agency";
import { getT } from "@/lib/i18n-server";

// Every page here is per-user and checked against the session at request time.
export const instant = false;

// Magik OS: the desktop (Home), the app windows, the menu bar and the Dock.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  const [viewer, { brand, franchise }] = await Promise.all([getViewer(), getAgency()]);
  // A client uses Magik OS once their onboarding is finished; until then, the setup assistant.
  if (viewer.role === "client" && (await setupPending(viewer))) redirect("/setup");
  const supabase = await createClient();
  const clientId = viewer.role === "client" ? viewer.clientId : null;
  const apps = appsFor(viewer.role, brand.hiddenApps, { platform: viewer.platformAdmin, franchise: !!franchise });
  const sells = (viewer.role === "admin" || viewer.role === "seller") && apps.some((a) => a.id === "crm");
  const serves = (viewer.role === "admin" || viewer.role === "seller" || viewer.role === "support") && apps.some((a) => a.id === "service");
  const [{ count }, face, toRate, feeding] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    clientId ? clientFaces().then((f) => f.get(clientId) ?? null) : null,
    // After a shoot, the client is asked how it went (where the studio has videographers).
    clientId && bookingOpen(brand) ? agencyDb().then((db) => pendingRatings(db, clientId)) : [],
    // Meta ads feed the CRM: their new leads are read whatever window is open.
    sells ? agencyDb().then((db) => db.from("lead_sources").select("id", { count: "exact", head: true }).eq("active", true)).then((r) => !!r.count) : false,
  ]);
  return (
    <>
      <Wallpaper />
      <Desktop
        viewer={{ id: viewer.id, name: displayName(viewer), email: viewer.email, role: viewer.role, roleLabel: t(ROLE_LABEL[viewer.role]), face }}
        apps={apps}
        unread={count ?? 0}
        preferences={viewer.preferences}
        home={
          <Suspense fallback={null}>
            <HomeDashboard viewer={viewer} />
          </Suspense>
        }
      >
        {children}
      </Desktop>
      {(feeding || serves) && <CallPulse leads={feeding} clients={serves} />}
      {clientId && <RateShoot viewerId={viewer.id} shoots={toRate} />}
    </>
  );
}
