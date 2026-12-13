"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { isLang, LANG_COOKIE, type Lang } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { agencyDb } from "@/lib/supabase/agency";
import { readPreferences } from "@/lib/preferences";
import type { Json } from "@/lib/database.types";

// The EN / FR switch: every page reads the cookie; a signed-in person's choice is also kept with
// their preferences.
export async function setLanguage(lang: Lang) {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (userId) {
    const { data: profile } = await supabase.from("profiles").select("preferences").eq("id", userId).maybeSingle();
    if (profile) {
      const preferences = readPreferences({ ...readPreferences(profile.preferences), lang });
      await (await agencyDb()).from("profiles").update({ preferences: preferences as unknown as Json }).eq("id", userId);
    }
  }
  refresh();
}
