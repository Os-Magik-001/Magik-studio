"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink, Undo2 } from "lucide-react";
import { SubmitButton, ActionForm } from "@/components/action-form";
import { useT } from "@/components/i18n";
import { Avatar, Badge, Button, buttonClass, cx } from "@/components/ui";
import { receiveStatement, sayStatementPaid } from "@/app/actions/franchise";
import { formatCalendarDate } from "@/lib/dates";
import { STATE } from "@/lib/franchise/share";
import type { Franchise, Statement } from "@/lib/franchise/data";
import { formatMoney } from "@/lib/onboarding";
import { monthTitle } from "@/lib/report/month";

// The pieces the Franchises app and a franchise's own page share.

export function FranchiseMark({ name, logo, size = 56 }: { name: string; logo: string | null; size?: number }) {
  return logo ? (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-black/40 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.24)]" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" className="max-h-[56%] max-w-[62%]" />
    </span>
  ) : (
    <Avatar name={name} size={size} />
  );
}

export function StatusBadge({ f }: { f: Pick<Franchise, "status" | "paused"> & { ready?: boolean } }) {
  const t = useT();
  if (f.status === "ended") return <Badge>{t("Ended", "Terminée")}</Badge>;
  if (f.paused) return <Badge tone="danger">{t("Paused", "Suspendue")}</Badge>;
  if (f.status === "active") return <Badge tone="success">{t("Active", "Active")}</Badge>;
  return f.ready ? <Badge tone="accent">{t("Ready to launch", "Prête à lancer")}</Badge> : <Badge tone="warning">{t("Being set up", "En installation")}</Badge>;
}

// Copies something, and says it did.
export function CopyButton({ text, label, onCopied, variant = "primary" }: { text: string; label: string; onCopied?: () => void; variant?: "primary" | "secondary" }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
        onCopied?.();
      }}
    >
      {copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} {copied ? t("Copied", "Copié") : label}
    </Button>
  );
}

// A number with its name, on a pane of glass.
export function Figure({ label, value, note, strong }: { label: string; value: string; note?: ReactNode; strong?: boolean }) {
  return (
    <div className="lg flex min-w-0 flex-col justify-between gap-3 rounded-[26px] p-4 @min-[40rem]:p-5">
      <p className="text-[15px] font-medium text-ink-2">{label}</p>
      <div>
        <p className={cx("font-display text-[23px] leading-none font-semibold tracking-[-0.03em] whitespace-nowrap tabular-nums @min-[40rem]:text-[30px] @min-[72rem]:text-[34px]", strong ? "text-accent" : "text-ink")}>{value}</p>
        <p className="mt-2 min-h-[20px] text-[14px] text-muted">{note}</p>
      </div>
    </div>
  );
}

// The monthly statements, newest first. The first studio marks what it received; the franchise
// says what it sent.
export function Statements({ rows, side, empty }: { rows: Statement[]; side: "house" | "franchise"; empty: string }) {
  const t = useT();
  if (!rows.length) return <p className="lg rounded-[28px] px-6 py-10 text-center text-[16px] text-muted">{empty}</p>;
  return (
    <ul className="lg crm-group">
      {rows.map((s) => {
        const undo = side === "house" ? !!s.paidAt : !!s.sentAt;
        const mine = side === "house" || !s.paidAt;
        const day = (d: string) => formatCalendarDate(d, "dayMonth", t.lang);
        return (
          <li key={s.id} className="crm-line">
            <div className="crm-line-in flex-wrap gap-y-3">
              <div className="min-w-0 flex-1 basis-[210px]">
                <p className="text-[18px] font-semibold text-ink first-letter:uppercase">{monthTitle(s.month.slice(0, 7), t.lang)}</p>
                <p className="text-[15px] text-muted">
                  {s.total === 0 ? t("Nothing to pay", "Rien à payer") : t(`Due ${day(s.dueOn)}`, `À payer le ${day(s.dueOn)}`)}
                </p>
              </div>
              <p className="text-[20px] font-semibold text-ink tabular-nums">{formatMoney(s.total, s.currency, t.lang)}</p>
              {s.total > 0 && <Badge tone={STATE[s.state].tone}>{t(STATE[s.state].label)}</Badge>}
              <div className="flex items-center gap-2">
                {mine && s.total > 0 && (
                  <form action={side === "house" ? receiveStatement : sayStatementPaid}>
                    <input type="hidden" name="statementId" value={s.id} />
                    {undo && <input type="hidden" name="undo" value="1" />}
                    {undo ? (
                      <button type="submit" className="crm-round h-[38px]! w-[38px]!" aria-label={t("Undo", "Annuler")} title={t("Undo", "Annuler")}>
                        <Undo2 size={17} aria-hidden />
                      </button>
                    ) : (
                      <button type="submit" className={buttonClass("primary", "sm")}>
                        <Check size={16} aria-hidden /> {side === "house" ? t("Received", "Reçu") : t("I paid it", "J'ai payé")}
                      </button>
                    )}
                  </form>
                )}
                <a href={`/statements/${s.id}`} target="_blank" rel="noreferrer" className="crm-round h-[38px]! w-[38px]!" aria-label={t("Open the statement", "Ouvrir le relevé")} title={t("Open the statement", "Ouvrir le relevé")}>
                  <ExternalLink size={17} aria-hidden />
                </a>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// One small form with one button, for the actions that answer something.
export function OneButton({ action, fields, children, variant, pending }: { action: React.ComponentProps<typeof ActionForm>["action"]; fields: Record<string, string>; children: ReactNode; variant?: "primary" | "secondary" | "ghost" | "danger"; pending?: string }) {
  return (
    <ActionForm action={action} className="[&>p]:text-[15px]">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton variant={variant} pendingText={pending}>
        {children}
      </SubmitButton>
    </ActionForm>
  );
}
