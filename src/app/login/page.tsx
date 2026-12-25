import { Suspense } from "react";
import { brandText, type Brand } from "@/lib/brand";
import { BrandMark } from "@/components/brand";
import type { Metadata } from "next";
import { Wallpaper } from "@/components/shell/wallpaper";
import { LockClock } from "./lock-screen";
import { LoginForm } from "./login-form";
import { getBrand } from "@/lib/brand-server";
import { ownDoor } from "@/lib/own-door";
import { getT } from "@/lib/i18n-server";
import { l } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Sign in", "Connexion") };
}

const ERRORS = {
  "no-profile": l("Your account isn't set up in {product} yet. Ask your studio manager to add you.", "Votre compte n'est pas encore configuré dans {product}. Demandez au gestionnaire du studio de vous ajouter."),
  "other-studio": l("This account belongs to another studio. Sign in at your own studio's address.", "Ce compte appartient à un autre studio. Connectez-vous à l'adresse de votre studio."),
} as const;

// The lock screen: the desktop's wallpaper, the date and time, and the sign-in fields.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const [brand, t] = await Promise.all([getBrand(), getT()]);
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-between overflow-hidden px-4 pt-[9vh] pb-[7vh] text-white">
      <Wallpaper />
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-black/30" />
      <LanguageSwitch className="absolute top-4 right-4" />

      <LockClock />

      <div className="flex w-full max-w-[340px] flex-col items-center animate-rise-in">
        <div className="glass-bar flex h-[84px] w-[84px] items-center justify-center rounded-full">
          <BrandMark brand={brand} className="h-auto max-h-[42px] w-auto max-w-[47px]" />
        </div>
        <h1 className="on-wallpaper mt-3.5 font-display text-[20px] font-semibold tracking-tight">{brand.product}</h1>
        <p className="on-wallpaper mt-0.5 text-[13px] text-white/70">{t("Sign in to the studio", "Connectez-vous au studio")}</p>
        <Suspense fallback={<div className="h-[132px]" aria-busy="true" />}>
          <LoginBody searchParams={searchParams} brand={brand} />
        </Suspense>
        <p className="on-wallpaper mt-5 text-center text-[12px] text-white/60">{t("Forgot your password? Ask your studio manager to reset it.", "Mot de passe oublié ? Demandez au gestionnaire du studio de le réinitialiser.")}</p>
      </div>
    </main>
  );
}

async function LoginBody({
  searchParams,
  brand,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
  brand: Brand;
}) {
  const [{ next, error }, t] = await Promise.all([searchParams, getT()]);
  const message = error && error in ERRORS ? ERRORS[error as keyof typeof ERRORS] : null;
  // Signed in at another studio's address: the way to their own.
  const door = error === "other-studio" ? await ownDoor() : null;
  return (
    <div className="mt-6 w-full">
      {message && (
        <p role="alert" className="glass-pop mb-3 rounded-2xl px-3.5 py-2.5 text-center text-[13px] text-white">
          {door ? t("Your space is at another address.", "Votre espace est à une autre adresse.") : brandText(t(message), brand)}
        </p>
      )}
      {door && (
        <a href={door} className="glass-tint mb-3 flex h-12 items-center justify-center rounded-full px-5 text-[15px] font-semibold">
          {t("Go to my space", "Aller à mon espace")}
        </a>
      )}
      <LoginForm next={next ?? "/"} />
    </div>
  );
}
