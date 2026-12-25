"use client";

import { useState, type ReactNode } from "react";
import { LoaderCircle, Pencil, Plus } from "lucide-react";
import { saveClientInstagram } from "@/app/actions/studio";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { PageGlyph } from "@/components/analytics/figures";
import { PageFace } from "@/components/analytics/page-face";
import { AutoRefresh } from "@/components/auto-refresh";
import { useT } from "@/components/i18n";
import { Input, PageHeader, cx } from "@/components/ui";
import { useDismiss } from "@/components/use-dismiss";
import type { PictureState } from "@/lib/client-pictures";

// The top of a client's page: their face, taken from their Instagram. A manager presses it to
// say which account it is, and the picture follows.

export function ClientHeader({
  client,
  face,
  state,
  summary,
  eyebrow,
  actions,
  canEdit,
}: {
  client: { id: string; name: string; instagram: string | null };
  face: string | null;
  state: PictureState;
  summary: string;
  eyebrow: ReactNode;
  actions: ReactNode;
  canEdit: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useDismiss(open, () => setOpen(false));
  const handle = client.instagram;
  const looking = state === "looking";
  const circle = <PageFace src={face} name={client.name} size={72} ring={face ? "live" : "off"} />;

  const lead = (
    <div ref={root} className="relative shrink-0">
      {looking && <AutoRefresh seconds={3} />}
      {canEdit ? (
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={handle ? t("Change their Instagram", "Changer son Instagram") : t("Add their Instagram", "Ajouter son Instagram")}
          title={handle ? t("Change their Instagram", "Changer son Instagram") : t("Add their Instagram", "Ajouter son Instagram")}
          onClick={() => setOpen((o) => !o)}
          className="group relative block rounded-full"
        >
          {circle}
          <span className={cx("absolute -right-0.5 -bottom-0.5 flex h-[26px] w-[26px] items-center justify-center rounded-full ring-[3px] ring-[#26262a] transition-transform group-hover:scale-110", handle ? "bg-[#4a4a50] text-white" : "bg-accent text-accent-ink")}>
            {looking ? <LoaderCircle size={14} strokeWidth={2.6} className="animate-spin" aria-hidden /> : handle ? <Pencil size={12} strokeWidth={2.6} aria-hidden /> : <Plus size={15} strokeWidth={3} aria-hidden />}
          </span>
        </button>
      ) : (
        circle
      )}
      {open && <InstagramBox clientId={client.id} handle={handle} onDone={() => setOpen(false)} />}
    </div>
  );

  const account = handle ? (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <a href={`https://www.instagram.com/${encodeURIComponent(handle)}/`} target="_blank" rel="noreferrer" className="font-medium text-ink-2 hover:text-ink hover:underline">
        @{handle}
      </a>
      {state === "missing" && <span className="text-warning">{t("not found on Instagram", "introuvable sur Instagram")}</span>}
      {(looking || state === "waiting") && <span role="status">{looking ? t("getting the picture…", "photo en route…") : t("picture on its way", "photo à venir")}</span>}
    </span>
  ) : (
    canEdit && (
      <button type="button" onClick={() => setOpen(true)} className="font-medium text-accent hover:underline">
        {t("Add their Instagram", "Ajouter son Instagram")}
      </button>
    )
  );

  return (
    <PageHeader
      lead={lead}
      eyebrow={eyebrow}
      title={client.name}
      description={
        <>
          {summary}
          {account && <> · {account}</>}
        </>
      }
      actions={actions}
    />
  );
}

function InstagramBox({ clientId, handle, onDone }: { clientId: string; handle: string | null; onDone: () => void }) {
  const t = useT();
  const [typed, setTyped] = useState(handle ?? "");
  const same = !!handle && typed.trim().replace(/^@/, "").toLowerCase() === handle.toLowerCase();
  const empty = !typed.trim();
  return (
    <div role="dialog" aria-label={t("Their Instagram", "Son Instagram")} className="animate-pop-in absolute top-[84px] left-0 z-30 w-[290px] rounded-[20px] bg-[#303035] p-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14),inset_0_1px_0_rgba(255,255,255,0.18),0_24px_60px_rgba(0,0,0,0.55)]">
      <ActionForm action={saveClientInstagram} onSuccess={onDone} className="flex flex-col gap-3">
        <input type="hidden" name="clientId" value={clientId} />
        <label className="flex flex-col gap-2.5">
          <span className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <PageGlyph kind="instagram" size={24} /> {t("Their Instagram", "Son Instagram")}
          </span>
          <Input name="instagram" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("@cornerbakery", "@boulangerieducoin")} autoFocus autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-no-dictation />
        </label>
        <SubmitButton disabled={empty && !handle} variant={empty ? "secondary" : "primary"} pendingText={empty ? undefined : t("Getting the picture…", "Photo en route…")}>
          {empty && handle ? t("Remove", "Retirer") : same ? t("Update the picture", "Mettre à jour la photo") : t("Use their picture", "Utiliser sa photo")}
        </SubmitButton>
      </ActionForm>
    </div>
  );
}
