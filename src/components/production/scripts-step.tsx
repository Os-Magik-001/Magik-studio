"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Wide, type Head } from "@/components/production/frame";
import { NextStep } from "@/components/production/stage";
import { cx } from "@/components/ui";
import { approveScriptsForClient, sendScripts, writeScripts } from "@/app/actions/production";

// The scripts, read one at a time, and the one thing to do with them now.

type Job = "write" | "revise" | "send" | "approve";
const ACTION = { write: writeScripts, revise: writeScripts, send: sendScripts, approve: approveScriptsForClient };

export function ScriptButtons({ clientId, counts }: { clientId: string; counts: Record<Job, number> }) {
  const t = useT();
  const scripts = (n: number) => [n === 1 ? "script" : "scripts", n <= 1 ? "script" : "scripts"] as const;
  const label: Record<Job, [string, string]> = {
    write: [t(`Write ${counts.write} ${scripts(counts.write)[0]}`, `Écrire ${counts.write} ${scripts(counts.write)[1]}`), t("Starting…", "Lancement…")],
    revise: [t(`Make their changes (${counts.revise})`, `Faire ses changements (${counts.revise})`), t("Starting…", "Lancement…")],
    send: [t("Send to the client", "Envoyer au client"), t("Sending…", "Envoi…")],
    approve: [t("Approve for them", "Approuver à sa place"), t("Approving…", "Approbation…")],
  };
  // The first of these with something to do is the button; the others stay quiet beside it.
  const jobs = (["revise", "write", "send", "approve"] as Job[]).filter((j) => counts[j] > 0);
  return (
    <>
      {[...jobs].reverse().map((job) => {
        const main = job === jobs[0] && job !== "approve";
        return (
          <ActionForm key={job} action={ACTION[job]}>
            <input type="hidden" name="clientId" value={clientId} />
            {job === "revise" && <input type="hidden" name="mode" value="revise" />}
            <SubmitButton variant={main ? "primary" : "secondary"} className={main ? "prod-cta" : "h-11 text-[15px]"} pendingText={label[job][1]}>
              {label[job][0]} {main && <ArrowRight size={19} strokeWidth={2.4} aria-hidden />}
            </SubmitButton>
          </ActionForm>
        );
      })}
    </>
  );
}

export type ScriptItem = { id: string; title: string; status: string; dot: string; busy: boolean; doc: ReactNode };

export function ScriptReader({ head, title, line, clientId, counts, items }: { head: Head; title: string; line: string; clientId: string; counts: Record<Job, number>; items: ScriptItem[] }) {
  const t = useT();
  const [id, setId] = useState<string | null>(null);
  const at = Math.max(0, items.findIndex((i) => i.id === id));
  const item = items[at];
  const none = !Object.values(counts).some(Boolean);
  const turn = "flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.07] text-ink hover:bg-white/[0.14] disabled:opacity-25";
  return (
    <Wide head={head} title={title} line={line} actions={none ? <NextStep /> : <ScriptButtons clientId={clientId} counts={counts} />}>
      <div className="grid items-start gap-4 @min-[60rem]:grid-cols-[300px_minmax(0,1fr)]">
        <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 @min-[60rem]:flex-col @min-[60rem]:overflow-visible">
          {items.map((it, i) => (
            <li key={it.id} className="shrink-0 @min-[60rem]:shrink">
              <button type="button" aria-current={i === at ? "true" : undefined} onClick={() => setId(it.id)} className={cx("flex w-full max-w-[250px] items-center gap-3 rounded-[20px] p-3 pr-4 text-left @min-[60rem]:max-w-none", i === at ? "lg" : "hover:bg-white/[0.05]")}>
                <span aria-hidden className={cx("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums", i === at ? "bg-accent text-accent-ink" : "bg-white/8 text-ink-2")}>
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15.5px] font-semibold tracking-[-0.01em] text-ink">{it.title}</span>
                  <span className="flex items-center gap-1.5 text-[13.5px] text-ink-2">
                    <span aria-hidden className={cx("h-2 w-2 shrink-0 rounded-full", it.busy && "animate-pulse")} style={{ background: it.dot }} /> <span className="truncate">{it.status}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {item && (
          <div className="lg min-w-0 rounded-[30px] p-5 @min-[60rem]:p-8">
            <div className="mb-6 flex items-center gap-3">
              <h3 className="min-w-0 flex-1 text-[26px] leading-tight font-bold tracking-[-0.028em] text-ink">{item.title}</h3>
              {items.length > 1 && (
                <>
                  <button type="button" className={turn} disabled={at === 0} onClick={() => setId(items[at - 1].id)} aria-label={t("Previous script", "Script précédent")}>
                    <ArrowLeft size={19} aria-hidden />
                  </button>
                  <button type="button" className={turn} disabled={at === items.length - 1} onClick={() => setId(items[at + 1].id)} aria-label={t("Next script", "Script suivant")}>
                    <ArrowRight size={19} aria-hidden />
                  </button>
                </>
              )}
            </div>
            {item.doc}
          </div>
        )}
      </div>
    </Wide>
  );
}
