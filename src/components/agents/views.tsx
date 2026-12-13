"use client";

import type { ReactNode } from "react";
import type { Charte, DesignBrief, Pillar, ShootPlan, SoundReport, TrendAudio, TrendFindings, TrendReel } from "@/lib/agent-types";
import { templateById } from "@/lib/design-templates";
import { parseBrandType } from "@/lib/typography";
import { Badge } from "@/components/ui";
import { LocalDate } from "@/components/local-date";
import { useT } from "@/components/i18n";
import { FontChooser, Palette, TypeSpecimen } from "@/components/agents/brand-identity";

// Read-only views of what the agents wrote. Their content is the agents' own words; the labels
// around it follow the person's language.

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="kicker">{title}</h3>
      {children}
    </div>
  );
}

function Bullets({ items }: { items: string[] }) {
  const t = useT();
  if (!items.length) return <p className="text-sm text-muted">{t("None.", "Aucun.")}</p>;
  return (
    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-ink-2">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

export function StrategyView({
  niche,
  keywords,
  accounts,
  business,
  audience,
  needs,
  pillars,
  charte,
  clientId,
  clientName,
}: {
  niche: string | null;
  keywords: string[];
  accounts: string[];
  business: string | null;
  audience: string | null;
  needs: string[];
  pillars: Pillar[];
  charte: Charte | null;
  // With them, the fonts can be approved or changed here (the client's Brand & strategy page).
  clientId?: string;
  clientName?: string;
}) {
  const t = useT();
  const type = parseBrandType(charte?.type);
  const sample = {
    title: clientName || niche?.split(/[,(]/)[0] || t("Your brand", "Votre marque"),
    accent: pillars[0]?.name ?? t("made with care", "fait avec soin"),
    body: niche ?? t("Every caption of every video reads like this.", "Chaque sous-titre de chaque vidéo se lit ainsi."),
  };
  return (
    <div className="flex flex-col gap-7">
      <Section title={t("Niche", "Créneau")}>
        <p className="font-serif text-2xl text-ink">{niche}</p>
        <div className="flex flex-wrap gap-1.5 text-xs text-muted">
          {keywords.map((k) => (
            <span key={k} className="rounded-full bg-white/8 px-2 py-0.5">#{k}</span>
          ))}
          {accounts.map((a) => (
            <span key={a} className="rounded-full bg-white/8 px-2 py-0.5">@{a}</span>
          ))}
        </div>
      </Section>
      <div className="grid gap-6 @min-[48rem]:grid-cols-2">
        <Section title={t("The business", "L'entreprise")}>
          <p className="text-sm leading-relaxed text-ink-2">{business}</p>
        </Section>
        <Section title={t("Audience", "Public")}>
          <p className="text-sm leading-relaxed text-ink-2">{audience}</p>
        </Section>
      </div>
      <Section title={t("What the videos must achieve", "Ce que les vidéos doivent accomplir")}>
        <Bullets items={needs} />
      </Section>
      {charte && (
        <>
          <Section title={t("Colors", "Couleurs")}>
            <Palette palette={charte.palette} />
          </Section>
          {type && (
            <Section title={t("Fonts", "Polices")}>
              {clientId ? (
                <FontChooser clientId={clientId} type={type} sample={sample} />
              ) : (
                <TypeSpecimen fonts={type.fonts} colors={type.colors} {...sample} />
              )}
            </Section>
          )}
          <Section title={t("On video", "En vidéo")}>
            <dl className="grid gap-x-6 gap-y-3 text-sm @min-[48rem]:grid-cols-2">
              {[
                ...(type ? [] : [[t("Fonts", "Polices"), `${charte.fonts.headline} / ${charte.fonts.body}${charte.fonts.notes ? ` · ${charte.fonts.notes}` : ""}`]]),
                [t("Captions", "Sous-titres"), charte.captions.notes || charte.captions.preset],
                [t("Motion", "Animation"), charte.motion],
                [t("Music", "Musique"), charte.music_mood],
                [t("Tone of voice", "Ton"), charte.tone_of_voice],
                [t("Logo", "Logo"), charte.logo_usage],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="text-ink-2">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-2 grid gap-4 @min-[48rem]:grid-cols-3">
              <div>
                <div className="mb-1 text-xs text-muted">{t("Text on video", "Texte à l'écran")}</div>
                <Bullets items={charte.typography} />
              </div>
              <div>
                <div className="mb-1 text-xs text-success">{t("Do", "À faire")}</div>
                <Bullets items={charte.dos} />
              </div>
              <div>
                <div className="mb-1 text-xs text-danger">{t("Don't", "À éviter")}</div>
                <Bullets items={charte.donts} />
              </div>
            </div>
          </Section>
        </>
      )}
      {pillars.length > 0 && (
        <Section title={t("Content pillars", "Piliers de contenu")}>
          <div className="grid gap-3 @min-[48rem]:grid-cols-2">
            {pillars.map((p) => (
              <div key={p.name} className="rounded-xl bg-white/[0.04] p-3">
                <div className="text-sm font-medium text-ink">{p.name}</div>
                <p className="mt-1 text-[13px] text-muted">{p.description}</p>
                <Bullets items={p.ideas} />
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

const compact = (n: number | null) => (n === null ? "?" : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

export function FindingsView({ findings, reels, audio = [] }: { findings: TrendFindings; reels: TrendReel[]; audio?: TrendAudio[] }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm leading-relaxed text-ink">{findings.summary}</p>
      <Section title={t("Hooks that work", "Accroches qui marchent")}>
        <ul className="flex flex-col gap-2">
          {findings.hooks.map((h, i) => (
            <li key={i} className="rounded-xl bg-white/[0.04] p-3 text-sm">
              <div className="font-medium text-ink">{h.pattern}</div>
              <div className="text-ink-2">&ldquo;{h.example}&rdquo;</div>
              <div className="text-[13px] text-muted">{h.why}</div>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={t("Structures", "Structures")}>
        <div className="grid gap-3 @min-[48rem]:grid-cols-2">
          {findings.structures.map((s, i) => (
            <div key={i} className="rounded-xl bg-white/[0.04] p-3 text-sm">
              <div className="font-medium text-ink">
                {s.name} <span className="text-xs text-muted">· {s.length}</span>
              </div>
              <ol className="mt-1 list-decimal pl-5 text-ink-2">
                {s.beats.map((b, k) => (
                  <li key={k}>{b}</li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Section>
      <div className="grid gap-6 @min-[48rem]:grid-cols-2">
        <Section title={t("Editing", "Montage")}>
          <Bullets items={findings.editing} />
        </Section>
        <Section title={t("Text on screen", "Texte à l'écran")}>
          <Bullets items={findings.on_screen_text} />
        </Section>
        <Section title={t("Sound", "Son")}>
          <Bullets items={findings.audio} />
        </Section>
        <Section title={t("For the scripts", "Pour les scripts")}>
          <Bullets items={findings.scripting} />
        </Section>
      </div>
      {audio.length > 0 && (
        <Section title={t("Trending sounds", "Sons tendance")}>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {audio.map((a, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm">
                <span className="font-medium text-ink">{a.title}</span>
                <span className="text-ink-2">{a.artist}</span>
                <span className="text-xs text-muted">
                  {a.original ? t("original audio", "son original") : t("licensed song", "chanson sous licence")} ·{" "}
                  {t(`${a.reels} reel${a.reels > 1 ? "s" : ""} by ${a.creators} account${a.creators > 1 ? "s" : ""}`, `${a.reels} vidéo${a.reels > 1 ? "s" : ""} de ${a.creators} compte${a.creators > 1 ? "s" : ""}`)} · {compact(a.plays)} {t("plays", "vues")}
                  {a.bpm ? ` · ${Math.round(a.bpm)} BPM` : ""}
                </span>
                {a.link && (
                  <a href={a.link} target="_blank" rel="noreferrer" className="ml-auto text-[13px] text-accent hover:underline">
                    {t("Open in Instagram", "Ouvrir dans Instagram")}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={t("Video ideas for this client", "Idées de vidéos pour ce client")}>
        <div className="grid gap-3 @min-[48rem]:grid-cols-2">
          {findings.ideas.map((x, i) => (
            <div key={i} className="rounded-xl bg-white/[0.04] p-3 text-sm">
              <div className="font-medium text-ink">{x.title}</div>
              <div className="text-ink-2">{t("Hook", "Accroche")} : {x.hook}</div>
              <div className="text-[13px] text-muted">{x.outline}</div>
            </div>
          ))}
        </div>
      </Section>
      <Section title={t("Avoid", "À éviter")}>
        <Bullets items={findings.avoid} />
      </Section>
      <Section title={t(`The ${reels.length} reels studied`, `Les ${reels.length} vidéos étudiées`)}>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {reels.map((r, i) => (
            <li key={i} className="flex flex-col gap-1 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 text-[13px]">
                <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                  @{r.owner}
                </a>
                <span className="text-muted">
                  {compact(r.plays)} {t("plays", "vues")} · {compact(r.likes)} {t("likes", "j'aime")} · {r.duration ?? "?"} s{r.cutsPerSecond !== null ? ` · ${r.cutsPerSecond} ${t("cuts/s", "coupes/s")}` : ""}
                </span>
              </div>
              {r.hook && <div className="text-ink-2">{t("Hook", "Accroche")} : {r.hook}</div>}
              {r.audio && <div className="text-[13px] text-ink-2">{t("Sound", "Son")} : {r.audio}</div>}
              {r.why && <div className="text-[13px] text-muted">{r.why}</div>}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

const ALIGN = {
  start: { en: "starts on a downbeat", fr: "commence sur un temps fort" },
  hit: { en: "lined up so a drop lands on a key moment", fr: "calée pour qu'un drop tombe sur un moment clé" },
  end: { en: "back-timed to end on the last frame", fr: "calée pour finir sur la dernière image" },
};

// What the sound designer (agent 4) chose for a version.
export function SoundView({ sound }: { sound: SoundReport }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="leading-relaxed text-ink">{sound.concept}</p>
      <div className="rounded-xl bg-white/[0.04] p-3">
        <div className="kicker mb-1">{t("Music", "Musique")}</div>
        {sound.track ? (
          <>
            <div className="text-ink">
              <span className="font-medium">{sound.track.title}</span> <span className="text-ink-2">{t("by", "de")} {sound.track.artist}</span>
            </div>
            <div className="text-[13px] text-muted">
              {sound.track.library} · {sound.track.license}
              {sound.track.bpm ? ` · ${Math.round(sound.track.bpm)} BPM` : ""} · {t(ALIGN[sound.align])}
              {sound.at > 0 ? t(`, comes in at ${sound.at.toFixed(1)}s`, `, entre à ${sound.at.toFixed(1)} s`) : t(`, from ${sound.start.toFixed(1)}s into the track`, `, à partir de ${sound.start.toFixed(1)} s du morceau`)}
            </div>
            {sound.track.page && (
              <a href={sound.track.page} target="_blank" rel="noreferrer" className="text-[13px] text-accent hover:underline">
                {t("Source and licence", "Source et licence")}
              </a>
            )}
          </>
        ) : (
          <div className="text-ink-2">{t("No music: the dialogue plays alone.", "Pas de musique : le dialogue joue seul.")}</div>
        )}
      </div>
      {sound.trend && (
        <div className="rounded-xl bg-accent-soft p-3">
          <div className="kicker mb-1">{t("Trending sound to add when posting", "Son tendance à ajouter à la publication")}</div>
          <div className="text-ink">
            <span className="font-medium">{sound.trend.title}</span> <span className="text-ink-2">{t("by", "de")} {sound.trend.artist}</span>
            {sound.trend.link && (
              <a href={sound.trend.link} target="_blank" rel="noreferrer" className="ml-2 text-[13px] text-accent hover:underline">
                {t("Open in Instagram", "Ouvrir dans Instagram")}
              </a>
            )}
          </div>
          <p className="mt-1 text-[13px] text-ink-2">{sound.trend.use}</p>
          <p className="mt-1 text-xs text-muted">{t("Add it in the Instagram app when posting: licensed songs can't be in the exported file.", "Ajoutez-le dans l'app Instagram en publiant : les chansons sous licence ne peuvent pas être dans le fichier exporté.")}</p>
        </div>
      )}
      {sound.credits.length > 0 && (
        <div className="rounded-xl border border-warning/40 p-3">
          <div className="kicker mb-1 text-warning">{t("Credit to put in the caption", "Crédit à mettre dans la légende")}</div>
          {sound.credits.map((c, i) => (
            <p key={i} className="select-all font-mono text-[12.5px] text-ink-2">
              {c}
            </p>
          ))}
        </div>
      )}
      {sound.limits.map((l, i) => (
        <p key={i} className="text-xs text-warning">
          {l}
        </p>
      ))}
      {sound.sfx.length > 0 && (
        <div>
          <div className="kicker mb-1">{t("Sound effects", "Effets sonores")} ({sound.sfx.length})</div>
          <ul className="flex flex-col gap-0.5 text-[13px] text-ink-2">
            {sound.sfx.map((x, i) => (
              <li key={i}>
                <span className="font-mono text-muted">{x.at.toFixed(1)}s</span> {x.title} <span className="text-muted">· {x.library}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sound.notes && <p className="text-[13px] text-muted">{sound.notes}</p>}
    </div>
  );
}

// The motion director's brief: the concept, the system and a design prompt per scene. With
// `chosen`, it says when the templates changed after the brief was written.
export function DesignBriefView({ brief, chosen }: { brief: DesignBrief; chosen?: string[] }) {
  const t = useT();
  const stale = chosen?.some((id) => !brief.templates.includes(id));
  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="kicker">{t("Design brief", "Brief d'animation")}</span>
        <span className="text-xs text-muted">
          <LocalDate value={brief.written_at} preset="short" prefix={t("written ", "écrit le ")} />
        </span>
      </div>
      {stale && <p className="text-[13px] text-warning">{t("The templates changed since this brief: design the motion again.", "Les modèles ont changé depuis ce brief : refaites l'animation.")}</p>}
      <p className="leading-relaxed text-ink">{brief.concept}</p>
      <p className="text-[13px] text-ink-2">{brief.system}</p>
      <ol className="flex flex-col gap-2">
        {brief.scenes.map((s, i) => (
          <li key={i} className="rounded-xl bg-white/[0.04] p-3">
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="font-medium text-ink">{s.moment}</span>
              <Badge>{(() => { const tpl = templateById(s.template); return tpl ? (t.lang === "fr" ? tpl.fr.title : tpl.title) : s.template === "custom" ? t("Custom", "Sur mesure") : s.template; })()}</Badge>
            </div>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">{s.prompt}</p>
            {s.needs && <p className="mt-1 text-xs text-warning">{t("Needs", "Il faut")} : {s.needs}</p>}
          </li>
        ))}
      </ol>
      <p className="text-[13px] text-ink-2">
        <span className="font-medium text-ink">{t("Captions: ", "Sous-titres : ")}</span>
        {brief.captions}
      </p>
      <p className="text-[13px] text-ink-2">
        <span className="font-medium text-ink">{t("End card: ", "Carte de fin : ")}</span>
        {brief.end_card}
      </p>
      {brief.editor_notes && <p className="text-xs text-muted">{t("For the editor", "Pour le monteur")} : {brief.editor_notes}</p>}
    </div>
  );
}

export function ShootPlanView({ plan }: { plan: ShootPlan }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink">
        {plan.concept} <span className="text-muted">· {t("about", "environ")} {Math.round(plan.length_seconds)} s</span>
      </p>
      <ol className="flex flex-col gap-3">
        {plan.scenes.map((s, i) => (
          <li key={i} className="rounded-xl border border-line p-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium text-ink">
                {i + 1}. {s.name}
              </span>
              <span className="text-xs text-muted">
                {s.location} · {Math.round(s.seconds)} s
              </span>
            </div>
            <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-[13px] @min-[40rem]:grid-cols-[110px_1fr]">
              <dt className="text-muted">{t("Camera", "Caméra")}</dt>
              <dd className="text-ink-2">{s.setup}</dd>
              <dt className="text-muted">{t("Action", "Action")}</dt>
              <dd className="text-ink-2">{s.action}</dd>
              {s.lines && (
                <>
                  <dt className="text-muted">{t("Lines", "Répliques")}</dt>
                  <dd className="whitespace-pre-wrap text-ink">{s.lines}</dd>
                </>
              )}
              {s.on_screen_text && (
                <>
                  <dt className="text-muted">{t("On screen", "À l'écran")}</dt>
                  <dd className="text-ink-2">{s.on_screen_text}</dd>
                </>
              )}
              {s.notes && (
                <>
                  <dt className="text-muted">{t("Notes", "Notes")}</dt>
                  <dd className="text-ink-2">{s.notes}</dd>
                </>
              )}
            </dl>
          </li>
        ))}
      </ol>
      <div className="grid gap-4 @min-[40rem]:grid-cols-2">
        <Section title={t("B-roll", "Plans de coupe")}>
          <Bullets items={plan.broll} />
        </Section>
        <Section title={t("Props & wardrobe", "Accessoires et tenues")}>
          <Bullets items={plan.props_wardrobe} />
        </Section>
      </div>
    </div>
  );
}
