import { TriangleAlert } from "lucide-react";
import { LocalDate } from "@/components/local-date";
import { PageName } from "@/components/analytics/figures";
import type { Connection } from "@/lib/analytics/data";
import type { Kind } from "@/lib/analytics/types";
import { ConnectButton, Disconnect } from "./tools";

const CARDS: { provider: "meta" | "google"; title: string; kinds: Kind[]; text: string; keys: string }[] = [
  {
    provider: "meta",
    title: "Instagram and Facebook",
    kinds: ["instagram", "facebook"],
    text: "Sign in with Facebook, then tick your Page and the Instagram account linked to it. Instagram must be a business or creator account.",
    keys: "META_APP_ID and META_APP_SECRET",
  },
  {
    provider: "google",
    title: "Website, Google Search and YouTube",
    kinds: ["website", "search", "youtube"],
    text: "Sign in with the Google account that has your Google Analytics, your Search Console and your YouTube channel. Any one of the three is enough.",
    keys: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET",
  },
];

// The two sign-ins a page can come from, with what is already connected.
export function ConnectCards({ scope, canManage, connections, ready, namesKeys }: { scope: string; canManage: boolean; connections: Connection[]; ready: { meta: boolean; google: boolean }; namesKeys: boolean }) {
  return (
    <div className="grid gap-4 @min-[56rem]:grid-cols-2">
      {CARDS.map((card) => {
        const mine = connections.filter((c) => c.provider === card.provider);
        return (
          <section key={card.provider} className="frost flex flex-col gap-3 rounded-[20px] p-5">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-ink-2">
              {card.kinds.map((k) => (
                <PageName key={k} kind={k} />
              ))}
            </div>
            <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{card.title}</h3>
            <p className="text-[13px] leading-relaxed text-muted">{card.text} Read only: nothing is ever posted or changed.</p>
            {mine.map((c) => (
              <div key={c.id} className="rounded-[14px] bg-white/[0.045] px-3.5 py-3">
                <p className="text-[13px] text-ink">
                  Connected as <span className="font-semibold">{c.label}</span>
                  <span className="text-muted">
                    {" "}
                    · <LocalDate value={c.createdAt} preset="date" />
                  </span>
                </p>
                {c.status === "expired" && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-[12.5px] text-warning">
                    <TriangleAlert size={14} aria-hidden className="mt-px shrink-0" /> {c.error ?? "This access ended. Connect again."}
                  </p>
                )}
                {canManage && (
                  <div className="mt-2">
                    <Disconnect scope={scope} connection={c.id} name={c.label} />
                  </div>
                )}
              </div>
            ))}
            <div className="mt-auto pt-1">
              {!canManage ? (
                <p className="text-[12.5px] text-muted">A studio manager, or the client from their own account, connects the pages.</p>
              ) : ready[card.provider] ? (
                <ConnectButton provider={card.provider} scope={scope} variant={mine.length ? "secondary" : "primary"}>
                  {mine.some((c) => c.status === "expired") ? "Connect again" : mine.length ? "Add another account" : `Connect ${card.provider === "meta" ? "with Facebook" : "with Google"}`}
                </ConnectButton>
              ) : (
                <p className="rounded-[12px] bg-white/[0.045] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">{namesKeys ? `Not open yet: the server needs ${card.keys}.` : "Not open yet: this connection is being set up."}</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
