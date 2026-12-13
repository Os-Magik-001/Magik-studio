"use client";

import { Mrs_Saint_Delafield } from "next/font/google";
import { useNow } from "@/components/use-now";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";
import { localeOf, type L } from "@/lib/i18n";

const script = Mrs_Saint_Delafield({ weight: "400", subsets: ["latin"] });

// Home's greeting: the time of day, the person's name set big, what the place is for them.
export function Greeting({ name, line, signature }: { name: string; line: [L, L]; signature: L }) {
  const now = useNow(60_000);
  const t = useT();
  const hour = now?.getHours() ?? 12;
  const part =
    hour < 5 ? t("Good night", "Bonne nuit") : hour < 12 ? t("Good morning", "Bonjour") : hour < 18 ? t("Good afternoon", "Bon après-midi") : t("Good evening", "Bonsoir");
  const first = name.split(/\s+/)[0];
  const brand = useBrand();
  // Liquid Glass: today's date, the greeting set large and light, one quiet line.
  if (brand.look === "glass") {
    return (
      <section className="on-wallpaper relative animate-rise-in select-none pt-4 sm:pt-8">
        <p className="text-[15px] font-semibold text-white/75 first-letter:uppercase sm:text-[17px]">
          {now ? now.toLocaleDateString(localeOf(t.lang), { weekday: "long", month: "long", day: "numeric" }) : " "}
        </p>
        <h1 className="mt-1 font-display text-[40px] leading-[1.04] font-bold tracking-[-0.035em] text-white sm:text-[60px]">
          {now ? `${part}, ${first}` : " "}
        </h1>
        <p className="mt-3 text-[16px] text-white/70 sm:text-[19px]">
          {t(line[0])} {t(line[1])}
        </p>
      </section>
    );
  }
  // The simple look: one plain line, and what the place is for under it.
  if (brand.look === "simple") {
    return (
      <section className="on-wallpaper relative animate-rise-in select-none pt-6">
        <h1 className="font-display text-[34px] leading-[1.08] font-semibold tracking-[-0.025em] text-white sm:text-[46px]">
          {now ? `${part}, ${first}.` : " "}
        </h1>
        <p className="mt-2.5 text-[16px] text-white/70 sm:text-[18px]">
          {t(line[0])} {t(line[1])}
        </p>
      </section>
    );
  }
  return (
    <section className="on-wallpaper relative animate-rise-in select-none">
      <p className="inline-flex rounded-full border border-accent/45 bg-black/35 px-3.5 py-1 text-[14px] font-medium text-accent backdrop-blur-md">
        {now ? `${part},` : " "}
      </p>
      <h1 className="mt-3 font-serif text-[64px] leading-[0.95] font-semibold tracking-[-0.01em] text-white sm:text-[88px] xl:text-[104px]">
        {first}
        <span className="text-accent">.</span>
      </h1>
      <p className="mt-3 text-[17px] text-white/90 sm:text-[20px]">
        {t(line[0])} <span className="text-white/60">{t(line[1])}</span>
      </p>
      <p className={`${script.className} mt-1 -rotate-3 text-[34px] leading-none text-white/75 sm:text-[42px]`}>{t(signature)}</p>
    </section>
  );
}
