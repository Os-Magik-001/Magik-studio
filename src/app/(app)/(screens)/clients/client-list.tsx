"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ListChecks, Trash2, X } from "lucide-react";
import { deleteClient } from "@/app/actions/studio";
import { PageFace } from "@/components/analytics/page-face";
import { DeleteButton } from "@/components/delete-button";
import { useDesktop } from "@/components/desktop/context";
import { useT } from "@/components/i18n";
import { Button, Input, cx } from "@/components/ui";
import { clientAsk, sameName, type ClientHolds } from "@/lib/delete-words";

// The clients' folders. A manager can delete one from its bin, or tick several and delete them
// together. Together or not, each one goes through the same delete, one after the other, so a
// long list never runs out of time and one that is refused doesn't stop the rest.

export type ClientRow = { id: string; name: string; face: string | null; open: number; review: number; given?: boolean; holds: ClientHolds | null };

export function ClientList({ clients, manager }: { clients: ClientRow[]; manager: boolean }) {
  const t = useT();
  const router = useRouter();
  const desktop = useDesktop();
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [step, setStep] = useState({ at: 0, of: 0 });
  const [error, setError] = useState<string | null>(null);
  const [deleting, start] = useTransition();

  const shown = clients.filter((c) => !gone.has(c.id));
  const chosen = shown.filter((c) => picked.has(c.id));

  const leave = () => {
    setSelecting(false);
    setAsking(false);
    setPicked(new Set());
    setError(null);
  };
  const toggle = (id: string) => {
    setError(null);
    setAsking(false);
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const remove = () => {
    setError(null);
    setStep({ at: 1, of: chosen.length });
    start(async () => {
      const closed: string[] = [];
      const kept: { name: string; why: string }[] = [];
      for (const [i, c] of chosen.entries()) {
        if (i) setStep({ at: i + 1, of: chosen.length });
        const form = new FormData();
        form.set("clientId", c.id);
        form.set("confirm", c.name);
        const res = await deleteClient({}, form).catch(() => ({ error: t("The connection dropped. Try again.", "La connexion a coupé. Réessayez.") }) as Awaited<ReturnType<typeof deleteClient>>);
        // Someone else may have deleted it since the list was read: gone is gone.
        if (res.ok || res.data?.missing) {
          closed.push(c.id, ...(res.data?.gone?.split(",").filter(Boolean) ?? []));
          setGone((g) => new Set(g).add(c.id));
        } else kept.push({ name: c.name, why: res.error ?? "" });
      }
      if (kept.length) {
        setAsking(false);
        setError(kept.map((k) => `${k.name}\u00a0: ${k.why}`).join(" "));
      } else leave();
      // The windows open on them close, then the list is read again.
      if (closed.length) desktop.forget(closed);
      router.refresh();
    });
  };

  return (
    <div onKeyDown={(e) => e.key === "Escape" && selecting && !deleting && (e.stopPropagation(), asking ? setAsking(false) : leave())}>
      {manager && shown.length > 0 && (
        <div className={cx("mb-3", selecting ? "sticky top-2 z-10" : "flex justify-end")}>
          {!selecting ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => setSelecting(true)}>
              <ListChecks size={14} aria-hidden /> {t("Select", "Sélectionner")}
            </Button>
          ) : (
            <div className={cx("glass", asking ? "rounded-[20px] p-1.5" : "rounded-full")}>
              <div className={cx("flex items-center gap-1.5 py-1.5 pr-1.5", asking ? "pl-2.5" : "pl-4")}>
                <span className="mr-auto text-[13px] font-medium whitespace-nowrap text-ink tabular-nums" role="status">
                  {deleting ? t(`Deleting ${step.at} of ${step.of}…`, `Suppression ${step.at} sur ${step.of}…`) : t(`${chosen.length} selected`, `${chosen.length} sélectionné${chosen.length > 1 ? "s" : ""}`)}
                </span>
                <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={() => (setAsking(false), setPicked(chosen.length === shown.length ? new Set() : new Set(shown.map((c) => c.id))))}>
                  {chosen.length === shown.length ? t("None", "Aucun") : t("All", "Tous")}
                </Button>
                {!asking && (
                  <Button type="button" variant="danger" size="sm" disabled={!chosen.length} onClick={() => (setError(null), setAsking(true))}>
                    <Trash2 size={14} aria-hidden /> {t("Delete", "Supprimer")}
                  </Button>
                )}
                <button type="button" disabled={deleting} onClick={leave} aria-label={t("Stop selecting", "Quitter la sélection")} className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-white/10 hover:text-ink disabled:opacity-40">
                  <X size={15} aria-hidden />
                </button>
              </div>
              {asking && <Confirm chosen={chosen} deleting={deleting} onDelete={remove} onKeep={() => setAsking(false)} />}
            </div>
          )}
          {error && (
            <p role="alert" className="mt-2 rounded-[14px] bg-danger-soft px-3.5 py-2.5 text-[13px] text-ink">
              {error}
            </p>
          )}
        </div>
      )}

      <ul className="grid gap-3 @min-[40rem]:grid-cols-2">
        {shown.map((c) => {
          const on = picked.has(c.id);
          const line = (
            <>
              <PageFace src={c.face} name={c.name} size={44} />
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink">{c.name}</span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  {t(`${c.open} in progress`, `${c.open} en cours`)}
                  {c.given && ` · ${t("given by Magik", "confié par Magik")}`}
                  {c.review > 0 && ` · ${t(`${c.review} with client`, `${c.review} chez le client`)}`}
                </span>
              </span>
            </>
          );
          return (
            <li key={c.id} className={cx("flex flex-wrap items-center gap-2 rounded-xl frost p-2 transition-[border-color,box-shadow] hover:border-line-strong", selecting && on && "shadow-[0_0_0_2px_var(--accent)]!")}>
              {selecting ? (
                <button type="button" role="checkbox" aria-checked={on} aria-label={c.name} disabled={deleting} onClick={() => toggle(c.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left">
                  <span className={cx("grid size-[18px] shrink-0 place-items-center rounded-full border transition-colors", on ? "border-accent bg-accent text-accent-ink" : "border-white/45")}>{on && <Check size={12} strokeWidth={3} aria-hidden />}</span>
                  {line}
                </button>
              ) : (
                <>
                  <Link href={`/clients/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2">
                    {line}
                  </Link>
                  {manager && <DeleteButton action={deleteClient} field="clientId" id={c.id} bin typed={c.name} label={t(`Delete ${c.name}`, `Supprimer ${c.name}`)} ask={clientAsk(t, c.holds ?? undefined)} />}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Who goes, what goes with them, and a word to type: the client's name for one, "delete" for more.
function Confirm({ chosen, deleting, onDelete, onKeep }: { chosen: ClientRow[]; deleting: boolean; onDelete: () => void; onKeep: () => void }) {
  const t = useT();
  const asked = useId();
  const [typed, setTyped] = useState("");
  const [names] = useState(() => chosen.map((c) => c.name));
  const [holds] = useState(() =>
    chosen.reduce<ClientHolds>((s, { holds: h }) => (h ? { videos: s.videos + h.videos, invoices: s.invoices + h.invoices, contracts: s.contracts + h.contracts, people: s.people + h.people } : s), { videos: 0, invoices: 0, contracts: 0, people: 0 }),
  );
  const word = names.length === 1 ? names[0] : t("delete", "supprimer");
  const ready = sameName(typed, word);
  return (
    <form
      aria-labelledby={asked}
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !deleting) onDelete();
      }}
      className="flex flex-col gap-3 rounded-[14px] bg-danger-soft p-3.5"
    >
      <ul className="flex max-h-[104px] flex-wrap gap-1.5 overflow-y-auto">
        {names.map((n, i) => (
          <li key={i} className="max-w-full truncate rounded-full bg-black/25 px-2.5 py-1 text-[12.5px] font-medium text-ink">
            {n}
          </li>
        ))}
      </ul>
      <p id={asked} className="text-[13px] leading-relaxed text-ink">
        {clientAsk(t, holds, names.length)}
      </p>
      <label className="flex flex-col gap-1.5 text-[13px] text-ink-2">
        <span>
          {t("To confirm, type", "Pour confirmer, tapez")} <span className="font-semibold text-ink">{word}</span>
        </span>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} disabled={deleting} autoFocus autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-no-dictation />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="danger" size="sm" disabled={!ready || deleting}>
          {deleting ? t("Deleting…", "Suppression…") : t("Delete for good", "Supprimer pour de bon")}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={onKeep}>
          {t("Keep", "Garder")}
        </Button>
      </div>
    </form>
  );
}
