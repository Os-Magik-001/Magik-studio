import Link from "next/link";
import { CalendarDays, MapPin, Package } from "lucide-react";
import type { FilmBrief } from "@/lib/director/access";
import { readBeats } from "@/lib/script-view";
import { FORMAT_LABEL, type VideoFormat } from "@/lib/workflow";
import { ScriptDocument } from "@/components/scripts/script-document";
import { ScriptStatusBadge } from "@/components/status";
import { LocalDate } from "@/components/local-date";
import { getT } from "@/lib/i18n-server";

// A shoot counts as coming up until half a day after it started.
const recent = () => Date.now() - 12 * 3600_000;

// What the person filming needs to know beside the shots: the client, the video and its brief,
// when and where, what to bring, the brand's rules, and the whole script with its shoot plan.
export async function Brief({ brief, scriptHref }: { brief: FilmBrief; scriptHref: string | null }) {
  const t = await getT();
  const { video, shootPlan, kit, brand } = brief;
  const since = recent();
  const upcoming = brief.shoots.filter((s) => Date.parse(s.at) > since);
  const shoot = upcoming[0] ?? brief.shoots.at(-1) ?? null;
  const bring = [shoot?.needs, ...(shootPlan?.props_wardrobe ?? [])].filter(Boolean) as string[];
  const rules = [
    brand.tone && ["feel", t("Feel", "Ton"), brand.tone],
    brand.languages && ["language", t("Language", "Langue"), brand.languages],
    kit?.styleRules && ["style", t("Style rules", "Règles de style"), kit.styleRules],
    brand.avoid && ["never", t("Never", "À éviter"), brand.avoid],
  ].filter(Boolean) as [string, string, string][];

  return (
    <details className="frost group mb-5 rounded-[22px] p-4 open:pb-5 @min-[40rem]:p-5" open>
      <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="kicker">{t("The brief", "Le brief")}</span>
        <span className="text-[15px] font-semibold text-ink">{[brief.client, video?.title].filter(Boolean).join(" · ")}</span>
        {video && <span className="text-[12.5px] text-muted">{[FORMAT_LABEL[video.format as VideoFormat] ? t(FORMAT_LABEL[video.format as VideoFormat]) : video.format, video.aspect].join(" · ")}</span>}
      </summary>

      <div className="mt-4 grid gap-5 @min-[52rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4 text-[13.5px]">
          {video?.brief && (
            <div>
              <p className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("What the client wants", "Ce que veut le client")}</p>
              <p className="mt-1 leading-relaxed whitespace-pre-wrap text-ink">{video.brief}</p>
            </div>
          )}
          {shootPlan?.concept && (
            <div>
              <p className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("The idea", "L'idée")}</p>
              <p className="mt-1 leading-relaxed text-ink">
                {shootPlan.concept}
                {shootPlan.length_seconds ? <span className="text-muted"> · {t(`about ${Math.round(shootPlan.length_seconds)} seconds`, `environ ${Math.round(shootPlan.length_seconds)} secondes`)}</span> : null}
              </p>
            </div>
          )}
          {rules.length > 0 && (
            <dl className="grid gap-2">
              {rules.map(([key, label, value]) => (
                <div key={key}>
                  <dt className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{label}</dt>
                  <dd className={key === "never" ? "text-danger" : "text-ink"}>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4 text-[13.5px]">
          {shoot && (
            <div className="flex flex-col gap-1.5">
              <p className="flex items-center gap-2 text-ink">
                <CalendarDays size={15} className="text-muted" aria-hidden /> <LocalDate value={shoot.at} preset="full" />
              </p>
              {shoot.location && (
                <p className="flex items-center gap-2 text-ink">
                  <MapPin size={15} className="text-muted" aria-hidden /> {shoot.location}
                </p>
              )}
            </div>
          )}
          {bring.length > 0 && (
            <div>
              <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">
                <Package size={13} aria-hidden /> {t("Bring", "À apporter")}
              </p>
              <ul className="mt-1 list-disc pl-5 text-ink">
                {bring.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {kit && (kit.colors.length > 0 || kit.fonts.length > 0) && (
            <div>
              <p className="text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">{t("Brand", "Marque")}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {kit.colors.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 text-[12px] text-ink-2">
                    <span className="h-5 w-5 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]" style={{ background: c }} aria-hidden />
                    {c}
                  </span>
                ))}
                {kit.fonts.length > 0 && <span className="text-[12px] text-muted">{kit.fonts.join(", ")}</span>}
              </div>
              <p className="mt-1 text-[12px] text-muted">{t("Wardrobe and props in these colors read as the brand on camera.", "Vêtements et accessoires dans ces couleurs rappellent la marque à l'écran.")}</p>
            </div>
          )}
        </div>
      </div>

      {brief.script && (
        <details className="mt-5 rounded-[16px] border border-white/[0.08] p-4">
          <summary className="flex cursor-pointer flex-wrap items-center gap-3 text-[13.5px] font-medium text-ink">
            {t("The whole script and the shoot plan", "Le script complet et le plan de tournage")} <ScriptStatusBadge status={brief.script.status} />
            {scriptHref && (
              <Link href={scriptHref} className="ml-auto text-[12.5px] font-normal text-accent">
                {t("Open it on its page", "L'ouvrir sur sa page")}
              </Link>
            )}
          </summary>
          <div className="mt-4">
            <ScriptDocument beats={readBeats(brief.script.beats, brief.script.body)} body={brief.script.body} plan={shootPlan} showPlan />
          </div>
        </details>
      )}
    </details>
  );
}
