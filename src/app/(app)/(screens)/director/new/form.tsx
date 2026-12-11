"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Input, Select, cx } from "@/components/ui";
import { Field } from "@/components/field";
import { createSession } from "@/app/actions/director";

const MOST = 3;

export function NewFilm({ stories, places, clients, videos }: { stories: { id: string; name: string; line: string; beats: string[] }[]; places: string[]; clients: { id: string; name: string }[] | null; videos: { id: string; title: string; clientId: string | null }[] }) {
  const [story, setStory] = useState(stories[0].id);
  const [picked, setPicked] = useState<string[]>([]);
  const [client, setClient] = useState("");
  const today = new Date().toLocaleDateString("en-CA", { month: "short", day: "numeric" });
  const forClient = videos.filter((v) => !clients || !client || v.clientId === client);

  return (
    <ActionForm action={createSession} className="flex max-w-[860px] flex-col gap-7">
      <fieldset>
        <legend className="mb-2.5 text-[15px] font-semibold text-ink">1. What story are you telling?</legend>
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
        <legend className="mb-1 text-[15px] font-semibold text-ink">2. Where can you film?</legend>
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

      <div className="grid gap-4 @min-[44rem]:grid-cols-3">
        <Field label="Name of the film">
          <Input name="title" required maxLength={120} defaultValue={`B-roll, ${today}`} />
        </Field>
        {clients && (
          <Field label="For which client" hint="Leave empty for the studio's own.">
            <Select name="clientId" value={client} onChange={(e) => setClient(e.target.value)}>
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
          <Field label="For which video (optional)" hint="Its kept clips join that video's footage.">
            <Select name="videoId" defaultValue="">
              <option value="">No video yet</option>
              {forClient.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>

      <div>
        <SubmitButton pendingText="Planning your shots…" disabled={!picked.length} className="h-12 px-7 text-[15px]">
          Make my shot list
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
