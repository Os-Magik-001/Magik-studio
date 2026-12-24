"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui";
import { useT } from "@/components/i18n";

// Whose report: the studio's own, or a client's.
export function WhosePicker({ current, clients, month }: { current: string; clients: { id: string; name: string }[]; month: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <Select aria-label={t("Whose report", "Rapport de qui")} value={current} onChange={(e) => router.push(`/report?for=${e.target.value}&m=${month}`)} className="h-[44px] w-auto max-w-[260px] min-w-[180px] rounded-full pl-5 text-[16px] font-medium">
      <option value="studio">{t("The studio", "Le studio")}</option>
      {clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
        </option>
      ))}
    </Select>
  );
}
