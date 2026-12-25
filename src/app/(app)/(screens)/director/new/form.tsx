"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { createSession } from "@/app/actions/director";
import { useT } from "@/components/i18n";
import { localeOf } from "@/lib/i18n";

const MOST = 3;

type VideoChoice = { id: string; title: string; clientId: string | null; shots: number };

export function NewFilm({
  stories,
  places,
  clients,
  videos,
  preset,
}: {
  stories: { id: string; name: string; line: string; beats: string[] }[];
  places: { value: string; label: string }[];
  clients: { id: string; name: string }[] | null;
  // A video's shots: how many its script gives (0: no script to film from yet).
  videos: VideoChoice[];
  preset: { videoId: string; clientId: string | null } | null;
}) {
  const t = useT();
  const [story, setStory] = useState(stories[0].id);
  const [picked, setPicked] = useState<string[]>([]);
  const [client, setClient] = useState(preset?.clientId ?? "");
  const [videoId, setVideoId] = useState(preset?.videoId ?? "");
  const today = new Date().toLocaleDateString(localeOf(t.lang), { month: "short", day: "numeric" });
  const untitled = t(`B-roll, ${today}`, `Plans de coupe, ${today}`);
  const forClient = videos.filter((v) => !clients || !client || v.clientId === client);
  const video = forClient.find((v) => v.id === videoId) ?? null;
  // A video with a script: its shot list is the script's, nothing else to choose.
  const fromScript = !!video && video.shots > 0;
  const [title, setTitle] = useState(preset ? (videos.find((v) => v.id === preset.videoId)?.title ?? untitled) : untitled);

  const pickVideo = (id: string) => {
    setVideoId(id);
    const chosen = videos.find((v) => v.id === id);
    if (chosen) setTitle(chosen.title);
  };

  return (
    <ActionForm action={createSession} className="flex max-w-[860px] flex-col gap-7">
      {(clients || forClient.length > 0) && (
        <fieldset>
          <legend className="mb-2.5 text-[15px] font-semibold text-ink">{t("What are you filming?", "Que filmez-vous ?")}</legend>
          <div className="grid gap-4 @min-[44rem]:grid-cols-2">
            {clients && (
              <Field label={t("For which client", "Pour quel client")} hint={t("Leave empty for the studio's own.", "Laissez vide pour un tournage du studio.")}>
                <Select
                  name="clientId"
                  value={client}
                  onChange={(e) => {
                    setClient(e.target.value);
                    setVideoId("");
                  }}
                >
                  <option value="">{t("The studio", "Le studio")}</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {forClient.length > 0 && (
              <Field label={t("For which video (optional)", "Pour quelle vidéo (facultatif)")} hint={t("Its script becomes the shot list; kept clips join its footage.", "Son script devient la liste de plans; les clips gardés rejoignent ses images.")}>
                <Select name="videoId" value={videoId} onChange={(e) => pickVideo(e.target.value)}>
                  <option value="">{t("No video", "Aucune vidéo")}</option>
                  {forClient.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title}
                      {v.shots ? t(` · ${v.shots} shots in its script`, ` · ${v.shots} ${v.shots <= 1 ? "plan" : "plans"} dans son script`) : t(" · no script yet", " · pas encore de script")}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          {fromScript && (
            <p className="frost mt-3 flex items-start gap-2.5 rounded-[16px] p-3.5 text-[13.5px] text-ink-2">
              <FileText size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <span>
                {t(
                  `The shot list is this video's script: ${video.shots} shots, scene by scene, with the lines and the text on screen.`,
                  `La liste de plans est le script de cette vidéo : ${video.shots} ${video.shots <= 1 ? "plan" : "plans"}, scène par scène, avec le texte à dire et le texte à l'écran.`,
                )}
              </span>
            </p>
          )}
          {video && !fromScript && <p className="mt-3 text-[13px] text-muted">{t("No script to film from yet: pick a story and your places below.", "Pas encore de script à filmer : choisissez une histoire et vos lieux ci-dessous.")}</p>}
        </fieldset>
      )}

      {!fromScript && (
        <>
          <fieldset>
            <legend className="mb-2.5 text-[15px] font-semibold text-ink">{t("What story are you telling?", "Quelle histoire racontez-vous ?")}</legend>
            <div className="grid gap-2.5 @min-[44rem]:grid-cols-3">
              {stories.map((s) => (
                <label key={s.id} className={cx("frost flex cursor-pointer flex-col gap-1.5 rounded-[18px] p-4", story === s.id && "shadow-[inset_0_0_0_1.5px_var(--accent)]")}>
                  <input type="radio" name="story" value={s.id} checked={story === s.id} onChange={() => setStory(s.id)} className="sr-only" />
                  <span className="text-[15px] font-semibold text-ink">{s.name}</span>
                  <span className="text-[13px] leading-snug text-muted">{s.line}</span>
                  <span className="mt-1 text-[11.5px] font-semibold tracking-[0.1em] text-accent uppercase">{s.beats.join(" · ")}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1 text-[15px] font-semibold text-ink">{t("Where can you film?", "Où pouvez-vous filmer ?")}</legend>
            <p className="mb-2.5 text-[13px] text-muted">{t(`Pick up to ${MOST} places.`, `Choisissez jusqu'à ${MOST} lieux.`)}</p>
            <div className="flex flex-wrap gap-2">
              {places.map(({ value: p, label }) => {
                const on = picked.includes(p);
                const full = !on && picked.length >= MOST;
                return (
                  <label key={p} className={cx("inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-[14px] font-medium", on ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]", full && "cursor-default opacity-40")}>
                    <input type="checkbox" name="place" value={p} checked={on} disabled={full} onChange={() => setPicked(on ? picked.filter((x) => x !== p) : [...picked, p])} className="sr-only" />
                    {label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <Field label={t("Name of the film", "Nom du tournage")} className="min-w-[240px] flex-1 @min-[44rem]:max-w-[420px]">
          <Input name="title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <SubmitButton pendingText={t("Planning your shots…", "Préparation de vos plans…")} disabled={!fromScript && !picked.length} className="h-12 px-7 text-[15px]">
          {fromScript ? t("Make my shot list from the script", "Créer ma liste de plans à partir du script") : t("Make my shot list", "Créer ma liste de plans")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
