import Link from "next/link";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { PageName } from "@/components/analytics/figures";
import type { Connection } from "@/lib/analytics/data";
import type { Kind } from "@/lib/analytics/types";
import { ConnectButton, Disconnect } from "./tools";

const SOURCES: { provider: "meta" | "google"; title: string; kinds: Kind[]; with: string }[] = [
  { provider: "meta", title: "Instagram and Facebook", kinds: ["instagram", "facebook"], with: "Facebook" },
  { provider: "google", title: "Website, Google Search and YouTube", kinds: ["website", "search", "youtube"], with: "Google" },
];

export type Ready = { meta: { on: boolean; own: boolean }; google: { on: boolean; own: boolean } };

// The two sign-ins, one row each, with the one thing to do next: add the keys (once, a studio
// manager), connect, or connect again.
export function ConnectRows({ scope, canManage, isManager, connections, ready }: { scope: string; canManage: boolean; isManager: boolean; connections: Connection[]; ready: Ready }) {
  return (
    <ol className="flex flex-col gap-3">
      {SOURCES.map((source, i) => {
        const mine = connections.filter((c) => c.provider === source.provider);
        const state = ready[source.provider];
        const ended = mine.some((c) => c.status === "expired");
        return (
          <li key={source.provider} className="frost flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[20px] p-4 @min-[40rem]:p-5">
            <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold ${mine.length && !ended ? "bg-success-soft text-success" : "bg-white/[0.08] text-ink-2"}`}>
              {mine.length && !ended ? <CircleCheck size={18} /> : i + 1}
            </span>
            <div className="min-w-0 flex-1 basis-[220px]">
              <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{source.title}</h3>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-muted">
                {source.kinds.map((k) => (
                  <PageName key={k} kind={k} />
                ))}
              </p>
              {mine.map((c) => (
                <div key={c.id} className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2">
                  <span>
                    Connected as <span className="font-medium text-ink">{c.label}</span>
                  </span>
                  {c.status === "expired" && (
                    <span className="inline-flex items-center gap-1 text-[12.5px] text-warning">
                      <TriangleAlert size={13} aria-hidden /> Access ended
                    </span>
                  )}
                  {canManage && <Disconnect scope={scope} connection={c.id} name={c.label} />}
                </div>
              ))}
              {/* Meta stops anyone who has no role on the studio's app on a page of its own. */}
              {source.provider === "meta" && state.on && canManage && (!mine.length || ended) && (
                <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
                  <span className="font-medium text-ink-2">Facebook says “App not active”?</span>{" "}
                  {isManager && state.own ? (
                    <>
                      Use the Facebook account that made the app, or add yours:{" "}
                      <Link href={`/analytics/setup?p=meta&for=${scope}`} className="text-ink underline decoration-white/30 underline-offset-2">
                        see how
                      </Link>
                      .
                    </>
                  ) : isManager ? (
                    "Your Facebook account isn't on the app yet. Ask the person who set up the keys to add it."
                  ) : (
                    "Your Facebook account has to be added first. Ask your studio, then connect again."
                  )}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!state.on ? (
                isManager ? (
                  <LinkButton href={`/analytics/setup?p=${source.provider}&for=${scope}`} variant="primary">
                    Set up
                  </LinkButton>
                ) : (
                  <span className="text-[13px] text-muted">Not open yet</span>
                )
              ) : canManage ? (
                <>
                  {isManager && state.own && (
                    <LinkButton href={`/analytics/setup?p=${source.provider}&for=${scope}`} variant="ghost" size="sm">
                      Keys
                    </LinkButton>
                  )}
                  <ConnectButton provider={source.provider} scope={scope} variant={mine.length && !ended ? "secondary" : "primary"}>
                    {ended ? "Connect again" : mine.length ? "Add an account" : `Connect with ${source.with}`}
                  </ConnectButton>
                </>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
