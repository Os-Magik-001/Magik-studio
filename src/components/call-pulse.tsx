"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Phone, X } from "lucide-react";
import { useT } from "@/components/i18n";

// Someone to call: their name, what about, and where the call is placed.
type Someone = { key: string; name: string; line: string; href: string };
type Beat = { url: string; every: number; app: string; read: (said: never) => Someone | null };

type Lead = { id: string | null; name: string | null; title: string; body: string | null };
type Client = { id: string; title: string; body: string | null; clientId: string | null };

// Wherever a manager or a seller is in Magik OS, whoever wants a call drops down like a call on
// an iPhone, with the way to call them: a new lead of the studio's Meta ads (asked for every two
// minutes), and a client of the client service (every minute). The app on screen shows them too.
export function CallPulse({ leads, clients }: { leads: boolean; clients: boolean }) {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const here = useRef(path);
  useEffect(() => {
    here.current = path;
  }, [path]);
  const [someone, setSomeone] = useState<Someone | null>(null);

  useEffect(() => {
    const beats: Beat[] = [];
    if (leads)
      beats.push({
        url: "/api/crm/pulse",
        every: 120_000,
        app: "/crm",
        read: ({ lead }: { lead: Lead | null }) => lead && { key: `lead-${lead.id}`, name: lead.name ?? lead.title, line: [lead.name ? t("New lead", "Nouveau lead") : null, lead.body].filter(Boolean).join(" · "), href: lead.id ? `/crm?lead=${lead.id}` : "/crm" },
      });
    if (clients)
      beats.push({
        url: "/api/service/pulse",
        every: 60_000,
        app: "/service",
        read: ({ news }: { news: Client | null }) => news && { key: news.id, name: news.title, line: news.body ?? "", href: news.clientId ? `/service?client=${news.clientId}` : "/service" },
      });
    let stopped = false;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const listen = (beat: Beat, wait: number) => {
      let since = new Date().toISOString();
      const ask = async () => {
        if (!stopped && document.visibilityState === "visible") {
          try {
            const res = await fetch(beat.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ since }), cache: "no-store" });
            const said = res.ok && !res.redirected ? ((await res.json()) as { now: string }) : null;
            if (said && !stopped) {
              since = said.now;
              const who = beat.read(said as never);
              if (who) {
                setSomeone(who);
                if (here.current.startsWith(beat.app) || here.current === "/") router.refresh();
              }
            }
          } catch {
            // Offline, or signed out: asked again at the next beat.
          }
        }
        if (!stopped) timers.set(beat.url, setTimeout(ask, beat.every));
      };
      timers.set(beat.url, setTimeout(ask, wait));
    };
    beats.forEach((beat, i) => listen(beat, 2500 + i * 1500));
    return () => {
      stopped = true;
      timers.forEach((timer) => clearTimeout(timer));
    };
  }, [router, leads, clients, t]);

  if (!someone) return null;
  return (
    <section key={someone.key} role="status" className="glass-pop lead-drop" aria-label={someone.name}>
      <span aria-hidden className="lead-drop-face">
        <Phone size={20} fill="currentColor" strokeWidth={0} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-semibold text-ink">{someone.name}</p>
        <p className="truncate text-[14.5px] text-ink-2">{someone.line}</p>
      </div>
      <Link href={someone.href} onClick={() => setSomeone(null)} className="flex h-11 shrink-0 items-center rounded-full bg-success px-5 text-[15.5px] font-semibold text-success-ink hover:brightness-110 active:scale-[0.97]">
        {t("Call", "Appeler")}
      </Link>
      <button type="button" onClick={() => setSomeone(null)} aria-label={t("Close", "Fermer")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink">
        <X size={18} aria-hidden />
      </button>
    </section>
  );
}
