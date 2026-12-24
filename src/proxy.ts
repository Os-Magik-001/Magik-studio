import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Static files skip the session check: images, and the Director's on-device models
    // (public/vendor), which are cached for a day and must never be cached as a redirect, and the
    // how-to video (public/guide), which a player reads piece by piece.
    "/((?!_next/static|_next/image|favicon.ico|vendor/|guide/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
