"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useT } from "@/components/i18n";
import { CallControls, CallState } from "./controls";
import { clearCall, usePhoneCall } from "./store";

// The call, on top of the desktop, whatever window is open: who, how long, mute, the keypad,
// hang up. Once it is over it leads to the contact, to say how it went.
export function CallBar() {
  const t = useT();
  const call = usePhoneCall();
  if (!call) return null;
  const over = call.phase === "ended";
  const file = call.kind === "client" ? `/service?client=${call.id}` : `/crm/contacts/${call.id}`;
  return (
    <section className="glass-pop call-bar" aria-label={t("Call in progress", "Appel en cours")}>
      <div className="min-w-0 flex-1 basis-[120px]">
        <Link href={file} className="block truncate text-[14.5px] font-semibold text-ink hover:underline">
          {call.name}
        </Link>
        <p role="status" className="text-[12.5px] text-ink-2 tabular-nums">
          <CallState call={call} />
          {call.recorded && !over && (
            <span className="ml-2 inline-flex items-center gap-1 text-danger">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-danger" /> {t("Recorded", "Enregistré")}
            </span>
          )}
        </p>
      </div>
      {over ? (
        <div className="flex items-center gap-1.5">
          {/* Nothing to write down about a call that never left. */}
          {!call.problem && (
            <Link href={file} className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink">
              {t("How did it go?", "Comment ça s'est passé ?")}
            </Link>
          )}
          <button type="button" onClick={clearCall} aria-label={t("Close", "Fermer")} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-ink">
            <X size={16} aria-hidden />
          </button>
        </div>
      ) : (
        <CallControls call={call} />
      )}
    </section>
  );
}
