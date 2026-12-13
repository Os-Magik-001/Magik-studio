import { translator, type Lang } from "@/lib/i18n";

// Supabase rejects passwords over 72 bytes; the studio asks for at least 8 characters.
export const MIN_PASSWORD = 8;

// What's wrong with a new password, in the person's language, or null.
export function passwordProblem(password: unknown, lang: Lang = "en") {
  const t = translator(lang);
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    return t(`Passwords need at least ${MIN_PASSWORD} characters.`, `Le mot de passe doit avoir au moins ${MIN_PASSWORD} caractères.`);
  }
  if (password.length > 72) return t("Passwords can be at most 72 characters.", "Le mot de passe peut avoir au plus 72 caractères.");
  return null;
}
