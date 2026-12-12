"use client";

import { useFormStatus } from "react-dom";
import { Clapperboard } from "lucide-react";
import { Button } from "@/components/ui";
import { filmVideo } from "@/app/actions/director";

function Submit({ label, variant, size }: { label: string; variant: "primary" | "secondary"; size?: "sm" | "md" }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} aria-busy={pending}>
      <Clapperboard size={size === "sm" ? 14 : 16} aria-hidden /> {pending ? "Opening the Director…" : label}
    </Button>
  );
}

// "Film it with the Director": opens the film of this video still being shot, or starts one
// whose shot list is the video's script.
export function FilmItButton({ videoId, label = "Film it with the Director", variant = "primary", size }: { videoId: string; label?: string; variant?: "primary" | "secondary"; size?: "sm" | "md" }) {
  return (
    <form action={filmVideo}>
      <input type="hidden" name="videoId" value={videoId} />
      <Submit label={label} variant={variant} size={size} />
    </form>
  );
}
