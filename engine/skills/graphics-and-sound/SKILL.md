---
name: graphics-and-sound
description: Using automatic captions, animated text, graphics, overlays, music and sound effects
formats: all
style: dynamic
agents: editor, sound
---

**Captions**
- Whenever there's speech, use `captions.mode: auto`. The engine times every kept word itself, so don't write caption items. Choose the look:
  - **`bold_pop`:** energetic creator reels. Settings: 2–3 words, `lower`, `center`, medium.
  - **`editorial`:** premium brands, testimonials. Keywords turn into italic serif.
  - **`karaoke_box`:** calm explainers and podcasts. Spoken words light up.
  - **`classic`:** ads that need maximum legibility.
  - **`minimal`:** cinematic pieces with little speech.
  - **`mixed_type`:** premium talking heads and walk-and-talks (real estate, coaches, beauty). Each phrase is a lockup: thin lead-in, one big key word in a colour gradient behind the person, small tail (see mixed-type-captions). Settings: `center`, medium, `as_spoken`; the highlight colour chosen against the footage; `highlight_words` become the big words. Don't also add hero titles over the same words.
- `highlight_words`: the product name, numbers, the promise and the payoff. Keep it to 3–4 words per reel (the owner, Oct 28: more reads as machine-made), so the highlight still means something.
- Highlight color: the brand's accent color if it reads on video; otherwise a warm yellow (#FFD84D). Keep caption text white.
- Use `manual` only for footage with no speech that still needs on-screen lines, and `off` for pure montage.

**Text you place**
- **Hero words** (`hero`, 1–3 words): the big idea of each 2–4s, shown as it's said, `pop` in, held 0.8–1.5s (the measured references hold 0.5–1.5s). Use one at a time.
- **`behind_subject`:** put a hero word or title behind the person when a person clearly fills the frame and their head sits in the upper half. This is the premium look; use it for 2–4 key moments, not every title.
  - The head should overlap the bottom 25–30% of the letters, never hide the middle.
  - Use `top` when the head is at about 25–40% of the frame height, `center` when it's lower.
- **`accent`:** one word in italic serif and the highlight color, like "did." in "Claude did.". Use it on hooks and payoffs.
- **`stacked`:** 2–3 line headlines for the hook or payoff, built line by line.
- **`boxed`:** a pinned call to action or chapter header.
- **`label`:** small asides ("no, seriously").
- **Animations:** `pop` for energy, `slide_up` for headlines, `fade` for calm or premium, `typewriter` for typed claims or prompts. Stay consistent: one or two kinds per video.

**Graphics** (they show what you say)
- **`comment_cta`:** when the call to action says "comment KEYWORD". Put it at y 0.6–0.7 and hold it to the end.
- **`follow_pill`:** on "follow me", or in the last 2s of organic reels.
- **`progress_bar`:** on reels over 30s that people should finish (tutorials, lists). Span the whole video.
- **`counter`:** on a number that proves something: views, raw length against final length ("1:16|0:55"), a price drop. Hold it 1.5–3s.
- **No emoji, ever** (the owner rejected them in captions and graphics): use typography marks instead (a glowing « ! » or « ? » set in the title font).
- **`circle`:** only when the notes ask for a circle in so many words (the engine takes it out otherwise). To point at something, push in on it as it's named.
- Don't stack more than two graphics at once, and don't cover the face.

**Overlays**
- **`cutaway`:** shows B-roll while the voice continues, so the speaker talks over what they describe.
  - This is the best way to hide a jump cut inside a sentence, and to show what you say.
  - Keep each 1–3s. Keep the speaker on screen at least 60% of the time.
- **`card`** (a floating clip or still, a few degrees of `tilt`): use it for proof, examples, screenshots, "before" shots.
  - Place it in the empty part of the frame, usually above or beside the head. Width 0.45–0.65.
  - 1.5–3s each; use `still: true` for a screenshot.

**Music** (when the library has a fitting track)
- Match the brand's music mood. Otherwise:
  - upbeat or hip-hop for energetic social
  - chill or lo-fi for lifestyle and talking heads
  - inspiring or corporate for brand pieces
  - cinematic for montage and premium ads
- `volume`: `medium` under continuous speech (it dips under speech by itself and stays audible, about 10 dB under the voices), `high` for mixed talk and wordless moments and for montage. `low` buries it under talk; keep that for a quiet voice over a busy track.
- `start` on a strong section of the track: use its first beat.
- For montage, place cuts on beats: beat times are `start + firstBeat + n × 60 / bpm`, measured in the track and shifted to the video timeline.
- No music on podcast clips unless asked, or when the voice is hard to hear.

**Sound effects** (about 10 per 40–60 s reel, each tied to an object's move, never one per graphic: see motion-sfx-sync)
- `pop` when a hero word, pill, card or graphic appears (not on every caption).
- `whoosh` on slides, zoom transitions, whips and big reframes, and when a title or bar leaves.
- `click` on typed text, ticks, counters and UI.
- `ding` on a positive result or something ticked off.
- `riser` into a drop or reveal.
- `hit` on the biggest reveal, once or twice.
- Never on a punchline or its laugh, never on a plain cut.
