import { Suspense } from "react";
import { brandText, type Brand } from "@/lib/brand";
import { BrandMark } from "@/components/brand";
import type { Metadata } from "next";
import { Wallpaper } from "@/components/shell/wallpaper";
import { LockClock } from "./lock-screen";
import { LoginForm } from "./login-form";
import { getBrand } from "@/lib/brand-server";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  "no-profile": "Your account isn't set up in {product} yet. Ask your studio manager to add you.",
  "other-studio": "This account belongs to another studio. Sign in at your own studio's address.",
};

// The lock screen: the desktop's wallpaper, the date and time, and the sign-in fields.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const brand = await getBrand();
  return (
    <main className="relative isolate flex min-h-dvh flex-col items-center justify-between overflow-hidden px-4 pt-[9vh] pb-[7vh] text-white">
      <Wallpaper />
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-black/30" />

      <LockClock />

      <div className="flex w-full max-w-[340px] flex-col items-center animate-rise-in">
        <div className="glass-bar flex h-[84px] w-[84px] items-center justify-center rounded-full">
          <BrandMark brand={brand} className="h-auto max-h-[42px] w-auto max-w-[47px]" />
        </div>
        <h1 className="on-wallpaper mt-3.5 font-display text-[20px] font-semibold tracking-tight">{brand.product}</h1>
        <p className="on-wallpaper mt-0.5 text-[13px] text-white/70">Sign in to the studio</p>
        <Suspense fallback={<div className="h-[132px]" aria-busy="true" />}>
          <LoginBody searchParams={searchParams} brand={brand} />
        </Suspense>
        <p className="on-wallpaper mt-5 text-center text-[12px] text-white/60">Forgot your password? Ask your studio manager to reset it.</p>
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
  const { next, error } = await searchParams;
  return (
    <div className="mt-6 w-full">
      {error && ERRORS[error] && (
        <p role="alert" className="glass-pop mb-3 rounded-2xl px-3.5 py-2.5 text-center text-[13px] text-white">
          {brandText(ERRORS[error], brand)}
        </p>
      )}
      <LoginForm next={next ?? "/"} />
    </div>
  );
}
