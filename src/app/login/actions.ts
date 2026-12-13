"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { fail, text, type ActionResult } from "@/lib/action-result";
import { getT } from "@/lib/i18n-server";
import { LANG_COOKIE } from "@/lib/i18n";
import { readPreferences } from "@/lib/preferences";

export async function signIn(_: ActionResult, formData: FormData): Promise<ActionResult> {
  const email = text(formData, "email").toLowerCase();
  const password = formData.get("password");
  const next = text(formData, "next") || "/";
  const t = await getT();
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail(t("Enter a valid email address.", "Entrez une adresse courriel valide."));
  if (typeof password !== "string" || !password) return fail(t("Enter your password.", "Entrez votre mot de passe."));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429) return fail(t("Too many attempts. Wait a minute and try again.", "Trop de tentatives. Attendez une minute et réessayez."));
    if (error.code === "user_banned") return fail(t("This account is paused. Ask your studio manager to resume it.", "Ce compte est en pause. Demandez au gestionnaire du studio de le réactiver."));
    return fail(t("Wrong email or password.", "Courriel ou mot de passe incorrect."));
  }
  // The language the person chose on another device comes with them, unless they just picked one here.
  const jar = await cookies();
  if (!jar.get(LANG_COOKIE) && data.user) {
    const { data: profile } = await supabase.from("profiles").select("preferences").eq("id", data.user.id).maybeSingle();
    const lang = readPreferences(profile?.preferences).lang;
    if (lang) jar.set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 400, sameSite: "lax" });
  }
  redirect(sameSite(next));
}

// Only a page of Magik OS: "/\evil.com", "//evil.com" or "/<tab>/evil.com" would leave the site.
function sameSite(next: string) {
  if (!next.startsWith("/")) return "/";
  try {
    const url = new URL(next, "http://magik.local");
    return url.origin === "http://magik.local" ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}
