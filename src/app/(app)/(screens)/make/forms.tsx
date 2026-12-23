"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { ASPECTS, FORMAT_LABEL } from "@/lib/workflow";
import { startMadeVideo } from "@/app/actions/make";
import { useT } from "@/components/i18n";
import { l, type L } from "@/lib/i18n";

const SHAPE: Record<(typeof ASPECTS)[number], L> = { "9:16": l("Vertical 9:16", "Vertical 9:16"), "1:1": l("Square 1:1", "Carré 1:1"), "16:9": l("Wide 16:9", "Horizontal 16:9") };

export type ClientTile = { id: string; name: string; colors: string[] };

export function NewVideoForm({ clients, studio }: { clients: ClientTile[]; studio: string }) {
  const t = useT();
  return (
    <ActionForm action={startMadeVideo} className="flex flex-col gap-4">
      <ClientPicker clients={clients} studio={studio} />
      <Field label={t("Name", "Nom")}>
        <Input name="title" required maxLength={160} placeholder={t("Mercedes B: the dealership", "Mercedes B : la concession")} />
      </Field>
      <div className="grid @min-[24rem]:grid-cols-2 gap-3">
        <Field label={t("Format", "Format")}>
          <Select name="format" defaultValue="social_short">
            {Object.entries(FORMAT_LABEL).map(([v, label]) => (
              <option key={v} value={v}>
                {t(label)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Shape", "Forme")}>
          <Select name="aspect" defaultValue="9:16">
            {ASPECTS.map((a) => (
              <option key={a} value={a}>
                {t(SHAPE[a])}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <SubmitButton pendingText={t("Starting…", "Création…")} className="self-start">
        {t("Start", "Commencer")}
      </SubmitButton>
    </ActionForm>
  );
}

// The client comes first: the video wears their brand.
function ClientPicker({ clients, studio }: { clients: ClientTile[]; studio: string }) {
  const t = useT();
  const [find, setFind] = useState("");
  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const all: ClientTile[] = [...clients, { id: "studio", name: studio, colors: [] }];
  const hits = new Set(all.filter((c) => plain(c.name).includes(plain(find.trim()))).map((c) => c.id));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[13px] font-medium text-ink-2">{t("Client", "Client")}</legend>
      {all.length > 8 && (
        <label className="relative">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
          <Input type="search" data-no-dictation value={find} onChange={(e) => setFind(e.target.value)} aria-label={t("Find a client", "Trouver un client")} placeholder={t("Find a client", "Trouver un client")} className="h-9 pl-9" />
        </label>
      )}
      <div className="-m-1 grid max-h-[232px] grid-cols-2 gap-2 overflow-y-auto p-1">
        {all.map((c) => (
          // Hidden by the search, not removed: the choice stays.
          <label
            key={c.id}
            className={cx(
              "lg-row flex min-w-0 cursor-pointer items-center gap-2.5 rounded-[14px] p-2 text-[13px] text-ink-2 transition-shadow hover:text-ink has-checked:text-ink has-checked:shadow-[0_0_0_2px_var(--accent),0_0_0_5px_rgb(var(--accent-rgb)/0.18)] has-focus-visible:shadow-[0_0_0_2px_var(--accent)]",
              !hits.has(c.id) && "hidden",
            )}
          >
            <input type="radio" name="clientId" value={c.id} required className="sr-only" />
            <Swatch colors={c.colors} name={c.name} />
            <span className="truncate font-medium">{c.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Swatch({ colors, name }: { colors: string[]; name: string }) {
  const stops = colors.map((c, i) => `${c} ${(i / colors.length) * 100}% ${((i + 1) / colors.length) * 100}%`).join(", ");
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-white/10 text-[13px] font-semibold text-ink-2 shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.25),inset_0_1px_0_rgba(255,255,255,0.3)]"
      style={colors.length ? { backgroundImage: `linear-gradient(135deg, ${stops})` } : undefined}
    >
      {colors.length ? null : name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
