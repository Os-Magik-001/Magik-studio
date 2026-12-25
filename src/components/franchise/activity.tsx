"use client";

import type { ReactNode } from "react";
import { Banknote, Camera, Check, FileSignature, Gift, Send, UserPlus, UsersRound } from "lucide-react";
import { IconChip } from "@/components/analytics/figures";
import { Ago } from "@/components/home/time";
import { useT } from "@/components/i18n";
import { Avatar, Badge } from "@/components/ui";
import { sayMoney } from "@/lib/franchise/share";
import type { Tone } from "@/lib/analytics/tones";
import type { Event, Person } from "@/lib/franchise/data";
import { l, type L } from "@/lib/i18n";

const KIND: Record<Event["kind"], { icon: ReactNode; tone: Tone; says: L }> = {
  client: { icon: <UsersRound />, tone: "blue", says: l("New client", "Nouveau client") },
  given: { icon: <Gift />, tone: "accent", says: l("Handed over by you", "Confié par vous") },
  paid: { icon: <Banknote />, tone: "green", says: l("Paid", "Payé") },
  sent: { icon: <Send />, tone: "violet", says: l("Video sent", "Vidéo envoyée") },
  approved: { icon: <Check />, tone: "aqua", says: l("Video approved", "Vidéo approuvée") },
  signed: { icon: <FileSignature />, tone: "blue", says: l("Contract signed", "Contrat signé") },
  shoot: { icon: <Camera />, tone: "orange", says: l("Shoot booked", "Tournage planifié") },
  person: { icon: <UserPlus />, tone: "pink", says: l("New on the team", "Nouveau dans l'équipe") },
};

// What happened at the franchise, newest first.
export function ActivityList({ events }: { events: Event[] }) {
  const t = useT();
  if (!events.length) return <p className="py-8 text-center text-[16px] text-muted">{t("Nothing yet.", "Rien pour l'instant.")}</p>;
  return (
    <ul className="flex flex-col gap-4">
      {events.map((e, i) => {
        const k = KIND[e.kind];
        return (
          <li key={i} className="flex items-center gap-3.5">
            <IconChip icon={k.icon} tone={k.tone} size={38} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] font-medium text-ink">{[e.who, e.what].filter(Boolean).join(" · ")}</p>
              <p className="truncate text-[14px] text-muted">
                {t(k.says)}
                {e.cents !== undefined && <> · {sayMoney(e.cents, e.currency ?? "CAD", t.lang)}</>}
              </p>
            </div>
            <span className="shrink-0 text-[14px] text-muted tabular-nums">
              <Ago at={e.at} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const ROLE: Record<string, L> = {
  admin: l("Manager", "Gestionnaire"),
  editor: l("Editor", "Monteur"),
  videographer: l("Videographer", "Vidéaste"),
  seller: l("Seller", "Vendeur"),
  support: l("Client service", "Service client"),
};

// Its team, the last seen first.
export function PeopleList({ people }: { people: Person[] }) {
  const t = useT();
  if (!people.length) return <p className="py-8 text-center text-[16px] text-muted">{t("Nobody yet.", "Personne pour l'instant.")}</p>;
  return (
    <ul className="flex flex-col gap-4">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3.5">
          <Avatar name={p.name} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-medium text-ink">{p.name}</p>
            <p className="truncate text-[14px] text-muted">{t(ROLE[p.role] ?? ROLE.admin)}</p>
          </div>
          {p.paused ? <Badge tone="danger">{t("Paused", "Suspendu")}</Badge> : <span className="shrink-0 text-[14px] text-muted">{p.seenAt ? <Ago at={p.seenAt} /> : t("Never came", "Jamais venu")}</span>}
        </li>
      ))}
    </ul>
  );
}
