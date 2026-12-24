"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Phone, X } from "lucide-react";
import { useT } from "@/components/i18n";

const EVERY_MS = 2 * 60_000;
type Lead = { id: string | null; name: string | null; title: string; body: string | null };

// Wherever a manager or a seller is in Magik OS, the studio's Meta ads are asked for new leads
// every two minutes, and one that comes in drops down like a call on an iPhone, with the way to
// call them. The CRM on screen shows them too.
export function LeadPulse() {
  const t = useT();
  const router = useRouter();
  const path = usePathname();
  const here = useRef(path);
  useEffect(() => {
    here.current = path;
  }, [path]);
  const [lead, setLead] = useState<Lead | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let since = new Date().toISOString();
    const beat = async () => {
      if (!stopped && document.visibilityState === "visible") {
        try {
          const res = await fetch("/api/crm/pulse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ since }), cache: "no-store" });
          const said = res.ok && !res.redirected ? ((await res.json()) as { now: string; lead: Lead | null }) : null;
          if (said && !stopped) {
            since = said.now;
            if (said.lead) {
              setLead(said.lead);
              if (here.current.startsWith("/crm")) router.refresh();
            }
          }
        } catch {
          // Offline, or signed out: asked again at the next beat.
        }
      }
      if (!stopped) timer = setTimeout(beat, EVERY_MS);
    };
    timer = setTimeout(beat, 2500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [router]);

  if (!lead) return null;
  return (
    <section key={lead.id} role="status" className="glass-pop lead-drop" aria-label={lead.title}>
      <span aria-hidden className="lead-drop-face">
        <Phone size={20} fill="currentColor" strokeWidth={0} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[17px] font-semibold text-ink">{lead.name ?? lead.title}</p>
        <p className="truncate text-[14.5px] text-ink-2">{[lead.name ? t("New lead", "Nouveau lead") : null, lead.body].filter(Boolean).join(" · ")}</p>
      </div>
      <Link href={lead.id ? `/crm?lead=${lead.id}` : "/crm"} onClick={() => setLead(null)} className="flex h-11 shrink-0 items-center rounded-full bg-success px-5 text-[15.5px] font-semibold text-success-ink hover:brightness-110 active:scale-[0.97]">
        {t("Call", "Appeler")}
      </Link>
      <button type="button" onClick={() => setLead(null)} aria-label={t("Close", "Fermer")} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink">
        <X size={18} aria-hidden />
      </button>
    </section>
  );
}
