"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { createSession } from "@/app/actions/director";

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
  places: string[];
  clients: { id: string; name: string }[] | null;
  // A video's shots: how many its script gives (0: no script to film from yet).
  videos: VideoChoice[];
  preset: { videoId: string; clientId: string | null } | null;
}) {
  const [story, setStory] = useState(stories[0].id);
  const [picked, setPicked] = useState<string[]>([]);
  const [client, setClient] = useState(preset?.clientId ?? "");
  const [videoId, setVideoId] = useState(preset?.videoId ?? "");
  const today = new Date().toLocaleDateString("en-CA", { month: "short", day: "numeric" });
  const forClient = videos.filter((v) => !clients || !client || v.clientId === client);
  const video = forClient.find((v) => v.id === videoId) ?? null;
  // A video with a script: its shot list is the script's, nothing else to choose.
  const fromScript = !!video && video.shots > 0;
  const [title, setTitle] = useState(preset ? (videos.find((v) => v.id === preset.videoId)?.title ?? `B-roll, ${today}`) : `B-roll, ${today}`);

  const pickVideo = (id: string) => {
    setVideoId(id);
    const chosen = videos.find((v) => v.id === id);
    if (chosen) setTitle(chosen.title);
  };

  return (
    <ActionForm action={createSession} className="flex max-w-[860px] flex-col gap-7">
      {(clients || forClient.length > 0) && (
        <fieldset>
          <legend className="mb-2.5 text-[15px] font-semibold text-ink">What are you filming?</legend>
          <div className="grid gap-4 @min-[44rem]:grid-cols-2">
            {clients && (
              <Field label="For which client" hint="Leave empty for the studio's own.">
                <Select
                  name="clientId"
                  value={client}
                  onChange={(e) => {
                    setClient(e.target.value);
                    setVideoId("");
                  }}
                >
                  <option value="">The studio</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {forClient.length > 0 && (
              <Field label="For which video (optional)" hint="Its script becomes the shot list, and the kept clips join its footage.">
                <Select name="videoId" value={videoId} onChange={(e) => pickVideo(e.target.value)}>
                  <option value="">No video</option>
                  {forClient.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title}
                      {v.shots ? ` · ${v.shots} shots in its script` : " · no script yet"}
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
                The shot list is this video&apos;s script: {video.shots} shots, scene by scene, with the lines to say and the text that goes on screen. The client&apos;s brief and brand rules are on the film&apos;s page.
              </span>
            </p>
          )}
          {video && !fromScript && <p className="mt-3 text-[13px] text-muted">This video has no script to film from yet: pick a story and your places below, or come back once the script is written.</p>}
        </fieldset>
      )}

      {!fromScript && (
        <>
          <fieldset>
            <legend className="mb-2.5 text-[15px] font-semibold text-ink">What story are you telling?</legend>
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
            <legend className="mb-1 text-[15px] font-semibold text-ink">Where can you film?</legend>
            <p className="mb-2.5 text-[13px] text-muted">Pick up to {MOST} places.</p>
            <div className="flex flex-wrap gap-2">
              {places.map((p) => {
                const on = picked.includes(p);
                const full = !on && picked.length >= MOST;
                return (
                  <label key={p} className={cx("inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-[14px] font-medium", on ? "bg-accent text-accent-ink" : "bg-white/[0.07] text-ink-2 hover:bg-white/[0.12]", full && "cursor-default opacity-40")}>
                    <input type="checkbox" name="place" value={p} checked={on} disabled={full} onChange={() => setPicked(on ? picked.filter((x) => x !== p) : [...picked, p])} className="sr-only" />
                    {p}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </>
      )}

      <div className="flex flex-wrap items-end gap-4">
        <Field label="Name of the film" className="min-w-[240px] flex-1 @min-[44rem]:max-w-[420px]">
          <Input name="title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <SubmitButton pendingText="Planning your shots…" disabled={!fromScript && !picked.length} className="h-12 px-7 text-[15px]">
          {fromScript ? "Make my shot list from the script" : "Make my shot list"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
