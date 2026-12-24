"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Select } from "@/components/ui";
import { useT } from "@/components/i18n";
import { refreshLeads, saveLeadPages } from "@/app/actions/meta-leads";

// CRM > Meta ads: its small controls.

const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

// Leaves for Facebook to sign in with the permissions of the lead ads; the answer comes back to
// CRM > Meta ads.
export function LeadsConnectButton({ children, variant = "primary" }: { children: ReactNode; variant?: "primary" | "secondary" }) {
  const t = useT();
  const [leaving, setLeaving] = useState(false);
  // Back from a page of Facebook's own: the button works again.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);
  return (
    <Button
      variant={variant}
      disabled={leaving}
      onClick={() => {
        setLeaving(true);
        window.location.assign(new URL(`/api/connect/meta/start?k=leads&tz=${encodeURIComponent(browserZone())}`, window.location.origin).href);
      }}
    >
      {leaving ? t("Opening…", "Ouverture…") : children}
    </Button>
  );
}

export type LeadPage = { id: string; name: string; picture: string | null; active: boolean; client: string | null; error: string | null };

function Picture({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex h-[32px] w-[32px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/[0.08] text-[14px] font-semibold text-muted">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

// Which Facebook Pages' lead forms feed the CRM, and whose leads each one brings: a client's (they
// then see them on their own desktop) or the studio's.
export function LeadPagesForm({ pages, clients }: { pages: LeadPage[]; clients: { id: string; name: string }[] }) {
  const t = useT();
  return (
    <ActionForm action={saveLeadPages} className="flex flex-col gap-4">
      <ul className="flex flex-col gap-1.5">
        {pages.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] bg-white/[0.045] px-3.5 py-2.5 hover:bg-white/[0.075]">
            <label className="flex min-w-[200px] flex-1 cursor-pointer items-center gap-3">
              <input type="checkbox" name="page" value={p.id} defaultChecked={p.active} className="h-[17px] w-[17px] shrink-0 accent-[var(--accent)]" />
              <Picture src={p.picture} name={p.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-medium text-ink">{p.name}</span>
                {p.error && p.active && <span className="mt-0.5 block text-[14px] text-warning">{p.error}</span>}
              </span>
            </label>
            {clients.length > 0 && (
              <label className="flex items-center gap-2 text-[15px] text-ink-2">
                {t("Leads of", "Leads de")}
                <Select name={`client:${p.id}`} defaultValue={p.client ?? ""} className="h-10 w-auto max-w-[220px] text-[15px]">
                  <option value="">{t("The studio", "Le studio")}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </li>
        ))}
      </ul>
      <div>
        <SubmitButton pendingText={t("Saving…", "Enregistrement…")}>{t("Save", "Enregistrer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

// Reads the new leads now.
export function RefreshLeads() {
  const t = useT();
  const [pending, start] = useTransition();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const answer = await refreshLeads();
            setNote(answer.error ? { ok: false, text: answer.error } : { ok: true, text: answer.message ?? "" });
          })
        }
      >
        <RefreshCw size={14} aria-hidden className={pending ? "animate-spin" : undefined} /> {pending ? t("Reading…", "Lecture…") : t("Refresh", "Actualiser")}
      </Button>
      {note && (
        <p role="status" className={note.ok ? "text-[15px] text-ink-2" : "text-[15px] text-danger"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
