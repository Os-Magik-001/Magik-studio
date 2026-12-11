"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, RefreshCw } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Select } from "@/components/ui";
import { useHydrated } from "@/components/local-date";
import { addSample, disconnect, planToCalendar, refreshNumbers, removeSample, savePages } from "@/app/actions/analytics";
import { KIND, type Kind } from "@/lib/analytics/types";

// The Analytics app's small controls.

const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

// The person's time zone, once the page is live (the server doesn't know it).
function useZone() {
  return useHydrated() ? browserZone() : "UTC";
}

// Leaves for Meta or Google to sign in; the answer comes back to the Pages screen.
export function ConnectButton({ provider, scope, children, variant = "primary" }: { provider: "meta" | "google"; scope: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  const [leaving, setLeaving] = useState(false);
  // Meta or Google may stop the sign-in on a page of their own (an app that isn't open to this
  // account, say). The browser's Back button then brings this page back as it was left: the
  // button has to work again, not stay on "Opening…".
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
        // A full navigation, not the router's: the address answers by sending the browser on
        // to Meta's or Google's own sign-in page.
        window.location.assign(new URL(`/api/connect/${provider}/start?for=${encodeURIComponent(scope)}&tz=${encodeURIComponent(browserZone())}`, window.location.origin).href);
      }}
    >
      {leaving ? "Opening…" : children}
    </Button>
  );
}

// The team picks whose pages to look at.
export function ScopePicker({ current, clients, tab, days }: { current: string; clients: { id: string; name: string; pages: boolean }[]; tab: string; days: number }) {
  const router = useRouter();
  const withPages = clients.filter((c) => c.pages);
  const without = clients.filter((c) => !c.pages);
  return (
    <Select aria-label="Whose pages" value={current} onChange={(e) => router.push(`/analytics?for=${e.target.value}&tab=${tab}&days=${days}`)} className="h-[36px] w-auto max-w-[240px] min-w-[170px] rounded-full pl-4 text-[13.5px] font-medium">
      <option value="studio">The studio&apos;s pages</option>
      {withPages.length > 0 && (
        <optgroup label="Clients with pages">
          {withPages.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
      {without.length > 0 && (
        <optgroup label="Not connected yet">
          {without.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
    </Select>
  );
}

export function RefreshButton({ scope }: { scope: string }) {
  return (
    <ActionForm action={refreshNumbers} className="flex items-center gap-3 [&>p]:mt-0">
      <input type="hidden" name="for" value={scope} />
      <SubmitButton variant="secondary" pendingText="Starting…">
        <RefreshCw size={14} aria-hidden /> Refresh
      </SubmitButton>
    </ActionForm>
  );
}

export function PlanToCalendar({ scope }: { scope: string }) {
  return (
    <ActionForm action={planToCalendar} className="flex flex-wrap items-center gap-x-3 gap-y-1 [&>p]:mt-0">
      <input type="hidden" name="for" value={scope} />
      <SubmitButton pendingText="Adding…">
        <CalendarPlus size={15} aria-hidden /> Add this week to my calendar
      </SubmitButton>
    </ActionForm>
  );
}

export function SampleButton({ scope }: { scope: string }) {
  const zone = useZone();
  return (
    <ActionForm action={addSample} className="[&>p]:text-left">
      <input type="hidden" name="for" value={scope} />
      <input type="hidden" name="zone" value={zone} />
      <SubmitButton variant="secondary" pendingText="Preparing the example…">
        See an example
      </SubmitButton>
    </ActionForm>
  );
}

export function RemoveSample({ scope }: { scope: string }) {
  return (
    <ActionForm action={removeSample} className="[&>p]:mt-0">
      <input type="hidden" name="for" value={scope} />
      <SubmitButton variant="secondary" size="sm" pendingText="Removing…">
        Remove the example
      </SubmitButton>
    </ActionForm>
  );
}

export function Disconnect({ scope, connection, name }: { scope: string; connection: string; name: string }) {
  const [sure, setSure] = useState(false);
  if (!sure) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setSure(true)}>
        Remove
      </Button>
    );
  }
  return (
    <ActionForm action={disconnect} className="flex flex-wrap items-center gap-2 [&>p]:mt-0">
      <input type="hidden" name="for" value={scope} />
      <input type="hidden" name="connection" value={connection} />
      <span className="text-[12.5px] text-muted">Remove {name} and its numbers?</span>
      <SubmitButton variant="danger" size="sm" pendingText="Removing…">
        Yes, remove
      </SubmitButton>
      <Button size="sm" variant="ghost" onClick={() => setSure(false)}>
        Keep
      </Button>
    </ActionForm>
  );
}

// A page's picture, or its initial when there is none (Meta's picture links stop working after
// a while).
function Picture({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex h-[32px] w-[32px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/[0.08] text-[12px] font-semibold text-muted">
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

export type FoundPage = { id: string; kind: Kind; name: string; handle: string | null; picture: string | null; active: boolean; followers: number | null; error: string | null };

// Which of the pages found are followed, and the time zone their days and hours are read in.
export function PagesForm({ scope, pages, zone }: { scope: string; pages: FoundPage[]; zone: string }) {
  const live = useHydrated();
  const zones = useMemo(() => {
    if (!live) return [zone];
    try {
      return [...new Set([zone, browserZone(), ...Intl.supportedValuesOf("timeZone")])];
    } catch {
      return [...new Set([zone, browserZone()])];
    }
  }, [live, zone]);
  const kinds = [...new Set(pages.map((p) => p.kind))];
  return (
    <ActionForm action={savePages} className="flex flex-col gap-5">
      <input type="hidden" name="for" value={scope} />
      {kinds.map((kind) => (
        <fieldset key={kind}>
          <legend className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink">
            <span aria-hidden className="h-[8px] w-[8px] rounded-full" style={{ background: KIND[kind].color }} />
            {KIND[kind].name}
          </legend>
          <ul className="flex flex-col gap-1.5">
            {pages.filter((p) => p.kind === kind).map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-[14px] bg-white/[0.045] px-3.5 py-2.5 hover:bg-white/[0.075]">
                  <input type="checkbox" name="page" value={p.id} defaultChecked={p.active} className="h-[17px] w-[17px] shrink-0 accent-[var(--accent)]" />
                  <Picture src={p.picture} name={p.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-ink">{p.name}</span>
                    <span className="block truncate text-[12px] text-muted">{[p.handle, p.followers != null ? `${p.followers.toLocaleString("en-US")} ${KIND[kind].audience}` : null].filter(Boolean).join(" · ") || KIND[kind].name}</span>
                    {p.error && p.active && <span className="mt-0.5 block text-[12px] text-warning">{p.error}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
      <label className="flex max-w-[340px] flex-col gap-1.5">
        <span className="text-[13px] font-medium text-ink-2">Time zone</span>
        <Select name="zone" defaultValue={zone} key={zones.length}>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replaceAll("_", " ")}
            </option>
          ))}
        </Select>
      </label>
      <div>
        <SubmitButton pendingText="Saving…">Save</SubmitButton>
      </div>
    </ActionForm>
  );
}
