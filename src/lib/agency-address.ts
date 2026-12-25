import "server-only";
import type { T } from "@/lib/i18n";
import { createPlatformClient } from "@/lib/supabase/admin";

// An agency's short name and its web addresses, as the platform's owner types them.

export const SLUG = /^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/;
const HOST = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

// "https://Studio.Example.com/login" and "studio.example.com:3000" are both studio.example.com.
export function readDomains(raw: string, t: T): string[] | string {
  const list = raw
    .split(/[\s,]+/)
    .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "").replace(/:\d+$/, ""))
    .filter(Boolean);
  const bad = list.find((d) => !HOST.test(d));
  if (bad) return t(`"${bad}" isn't a web address. Write it like studio.example.com.`, `« ${bad} » n'est pas une adresse web. Écrivez-la comme studio.example.com.`);
  return [...new Set(list)].slice(0, 10);
}

export async function domainsTaken(domains: string[], t: T, exceptId?: string) {
  if (!domains.length) return null;
  const { data } = await createPlatformClient().from("agencies").select("id, name, domains").overlaps("domains", domains);
  const other = (data ?? []).find((a) => a.id !== exceptId);
  const domain = other?.domains.find((d) => domains.includes(d));
  return other ? t(`${domain} already belongs to ${other.name}.`, `${domain} appartient déjà à ${other.name}.`) : null;
}
