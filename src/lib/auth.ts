import "server-only";
import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import { readPreferences, type Preferences } from "@/lib/preferences";
import { getAgency } from "@/lib/brand-server";

export type Role = Database["public"]["Enums"]["user_role"];

export type Viewer = {
  id: string;
  email: string;
  fullName: string | null;
  role: Role;
  clientId: string | null;
  agencyId: string;
  // The platform's owner: sees and creates agencies (Settings > Agencies).
  platformAdmin: boolean;
  preferences: Preferences;
  referralCode: string;
};

// Every page asks this first: when the database doesn't answer it, the page says so ("Something
// went wrong", with a button to try again) instead of waiting minutes. A read that failed is never
// taken for an account that isn't there.
const ANSWER_MS = 15_000;

export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const { data: claims, error: unsure } = await supabase.auth.getClaims();
  if (unsure?.name === "AuthRetryableFetchError") throw new Error(`The sign-in couldn't be checked: ${unsure.message}`);
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, client_id, agency_id, platform_admin, paused_at, preferences, referral_code")
    .eq("id", userId)
    .abortSignal(AbortSignal.timeout(ANSWER_MS))
    .maybeSingle();
  if (error) throw new Error(`The account couldn't be read: ${error.message}`);
  if (!profile) redirect("/login?error=no-profile");
  // An account opens its own studio's address only: the server reads the rows of the agency the
  // address belongs to, never another one's.
  const agency = await getAgency();
  if (profile.agency_id !== agency.id) redirect("/login?error=other-studio");
  // A paused account can't use the app until a studio manager resumes it, nor anybody of a studio
  // whose access is on hold.
  if (profile.paused_at || agency.paused) redirect("/paused");

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
    clientId: profile.client_id,
    agencyId: profile.agency_id,
    platformAdmin: profile.platform_admin,
    preferences: readPreferences(profile.preferences),
    referralCode: profile.referral_code,
  };
});

// Who takes a new client through their onboarding: the managers, the sellers and the client service.
export const WELCOME: Role[] = ["admin", "seller", "support"];

export async function requireRole(...roles: Role[]): Promise<Viewer> {
  const viewer = await getViewer();
  if (!roles.includes(viewer.role)) notFound();
  return viewer;
}

export const isStaff = (role: Role) => role !== "client";

export function displayName(p: { full_name?: string | null; fullName?: string | null; email: string }) {
  return p.full_name ?? p.fullName ?? p.email.split("@")[0];
}
