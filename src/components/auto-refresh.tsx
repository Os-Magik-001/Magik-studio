"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useWindowState } from "@/components/desktop/context";

// Never less often than this while a page watches something.
const LONGEST_MS = 60_000;

// Re-renders the page from the server while background work (a Claude edit) runs. Pauses
// while the tab is in the background, and while its window isn't the one in front (the router
// refreshes the focused window's page; this one catches up when it's clicked).
// One question at a time: the next waits for the last answer, and longer when that answer was
// slow. Asking on a fixed beat piled questions up on a slow database until nothing answered.
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  const win = useWindowState();
  const active = !win || (win.focused && win.visible);
  const [asking, start] = useTransition();
  const askedAt = useRef(0);
  useEffect(() => {
    if (!active || asking) return;
    const took = askedAt.current ? Date.now() - askedAt.current : 0;
    askedAt.current = 0;
    const id = setInterval(
      () => {
        if (document.visibilityState !== "visible") return;
        askedAt.current = Date.now();
        start(() => router.refresh());
      },
      Math.min(LONGEST_MS, Math.max(seconds * 1000, took * 3)),
    );
    return () => clearInterval(id);
  }, [router, seconds, active, asking]);
  return null;
}
