"use client";

import { useState } from "react";
import { KeyRound, PauseCircle, PlayCircle, Settings2, Trash2 } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Button, Input, cx } from "@/components/ui";
import { NewPasswordField } from "@/components/password-tools";
import { deleteMember, resetMemberPassword, setMemberPaused } from "@/app/actions/studio";
import { useBrand } from "@/components/brand";
import { useT } from "@/components/i18n";

type Panel = "password" | "pause" | "delete" | null;

// A person's account, managed from the Team list: a new password, pause or resume, delete.
export function MemberActions({ userId, name, email, paused, self }: { userId: string; name: string; email: string; paused: boolean; self: boolean }) {
  const [open, setOpen] = useState(false);
  const brand = useBrand();
  const t = useT();
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => {
    setPanel(null);
    setOpen(false);
  };

  if (!open) {
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} aria-label={t(`Manage ${name}'s account`, `Gérer le compte de ${name}`)}>
        <Settings2 size={14} aria-hidden /> {t("Manage", "Gérer")}
      </Button>
    );
  }

  const tab = (key: Exclude<Panel, null>, label: string, icon: React.ReactNode, danger?: boolean) => (
    <button
      type="button"
      onClick={() => setPanel(panel === key ? null : key)}
      aria-pressed={panel === key}
      className={cx(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors",
        panel === key ? (danger ? "bg-danger text-white" : "bg-white/[0.16] text-ink") : danger ? "text-danger hover:bg-danger-soft" : "text-ink-2 hover:bg-white/10",
      )}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div className="flex w-full flex-col gap-3 rounded-[14px] bg-white/[0.04] p-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)] @min-[40rem]:w-[360px]">
      <div className="flex flex-wrap items-center gap-1">
        {tab("password", t("Password", "Mot de passe"), <KeyRound size={14} aria-hidden />)}
        {!self && tab("pause", paused ? t("Resume", "Réactiver") : t("Pause", "Mettre en pause"), paused ? <PlayCircle size={14} aria-hidden /> : <PauseCircle size={14} aria-hidden />)}
        {!self && tab("delete", t("Delete", "Supprimer"), <Trash2 size={14} aria-hidden />, true)}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={close}>
          {t("Done", "Terminé")}
        </Button>
      </div>

      {panel === "password" && (
        <ActionForm action={resetMemberPassword} className="flex flex-col gap-2">
          <input type="hidden" name="userId" value={userId} />
          <NewPasswordField label={t("New password", "Nouveau mot de passe")} />
          <SubmitButton size="sm" pendingText={t("Saving…", "Enregistrement…")}>
            {t("Set password", "Définir le mot de passe")}
          </SubmitButton>
        </ActionForm>
      )}

      {panel === "pause" && (
        <ActionForm action={setMemberPaused} onSuccess={() => setPanel(null)} className="flex flex-col gap-2">
          <input type="hidden" name="userId" value={userId} />
          <input type="hidden" name="pause" value={paused ? "0" : "1"} />
          <p className="text-[13px] text-ink-2">
            {paused
              ? t(`${name} will be able to sign in again, with everything as they left it.`, `${name} pourra se reconnecter et retrouvera tout comme avant.`)
              : t(
                  `${name} won't be able to sign in or use ${brand.product} until you resume them. Nothing they made is removed.`,
                  `${name} ne pourra plus se connecter ni utiliser ${brand.product} jusqu'à sa réactivation. Rien de ce qu'il a fait n'est supprimé.`,
                )}
          </p>
          <SubmitButton size="sm" variant={paused ? "primary" : "secondary"} pendingText={paused ? t("Resuming…", "Réactivation…") : t("Pausing…", "Mise en pause…")}>
            {paused ? t("Resume the account", "Réactiver le compte") : t("Pause the account", "Mettre le compte en pause")}
          </SubmitButton>
        </ActionForm>
      )}

      {panel === "delete" && (
        <ActionForm action={deleteMember} className="flex flex-col gap-2">
          <input type="hidden" name="userId" value={userId} />
          <p className="text-[13px] text-ink-2">
            {t(
              `This deletes ${name}'s account for good. Their videos and files stay; their comments stay without their name. To confirm, type`,
              `Le compte de ${name} sera supprimé pour de bon. Ses vidéos et fichiers restent; ses commentaires restent sans son nom. Pour confirmer, tapez`,
            )}{" "}
            <span className="font-semibold text-ink">{email}</span>.
          </p>
          <Input name="confirm" autoComplete="off" spellCheck={false} placeholder={email} aria-label={t("Their email, to confirm", "Son courriel, pour confirmer")} />
          <SubmitButton size="sm" variant="danger" pendingText={t("Deleting…", "Suppression…")}>
            {t("Delete the account", "Supprimer le compte")}
          </SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
