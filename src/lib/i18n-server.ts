import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { LANG_COOKIE, isLang, langFromHeader, translator, type Lang } from "@/lib/i18n";

// The language of the request: the person's choice (the cookie the EN / FR switch sets), else the
// browser's. English outside a request (the agents' worker). Not inside "use cache" functions:
// pass the language in instead.
export const getLang = cache(async (): Promise<Lang> => {
  try {
    const chosen = (await cookies()).get(LANG_COOKIE)?.value;
    if (isLang(chosen)) return chosen;
    return langFromHeader((await headers()).get("accept-language"));
  } catch (e) {
    unstable_rethrow(e);
    return "en";
  }
});

export const getT = async () => translator(await getLang());
