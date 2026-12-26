# Mass clipping: what the engine was taught, and how well it does it

December 2026. How the eleven `clip-*` skills and the code in `engine/src/clips/` were made, what
was measured, and what isn't known. The reference videos were watched and measured privately; none
of them is used or shown anywhere.

## What it was learned from

1. **774 clips next to the 223 episodes they were cut from** (17 channels, 436 clips in French, 338
   in English): where each clip starts and ends in the episode, what was taken out, its first and
   last sentence, its title, and its views against the other clips of the same channel.
2. **68 Shorts watched frame by frame** for framing, rhythm, captions and titles.
3. **54 good Shorts measured for colour** (skin, whites, blacks).
4. **Public skills and tools for clipping.** Ideas only; no code was copied.

## What the 774 clips say

- **The moment decides, not the cut.** Nothing in the way a clip is cut explains its views. The best
  clip of an episode gets 4.5 times the views of the worst.
- **Nobody can tell in advance.** Shown two clips of the same episode without their views, the
  better one is found 29 times out of 53. So the app never shows a score, and the engine keeps
  every moment that passes instead of a top 5.
- YouTube's replay curve doesn't predict which clip takes off. It isn't used.
- Length: median 60 s, middle half 39 to 88 s. Clips of 100 s and over do about 1.3 times better.
- 41% of the talk between a clip's start and its end is taken out, in 4 cuts (middle half 2 to 7).
- 48% start inside a sentence, with the "so" or "in fact" dropped. First sentence: 12 words or
  fewer; last: 10 or fewer.
- 69% play in order; 14% open on a line from later (4.6 to 13.2 s), which neither helps nor hurts.
- About 180 ms are left after the last word, and 310 ms in the pauses kept inside.
- What wins: a judgment about the viewer's own life, a scene already happening, a private fact, a
  verdict people can argue with. What loses: definitions, procedures, market sizes, hedges,
  housekeeping, names only insiders know.

## Colour

On the 54 good Shorts: skin hue 108 to 125 degrees (median 116), skin saturation .18 to .34, whites
.68 to .95 (median .83), blacks 0 to .07. `colour.ts` brings raw footage inside those ranges and
leaves finished pictures alone. Exposure is read from the picture's whites and blacks, never from
how light someone's skin is. HDR from phones is converted close to Apple's own conversion.

## The exam

Eight full episodes, each with the shorts its own editors published. The engine's questions
(scouts, choice, cuts) were answered from the transcript alone, without seeing those shorts. Four
episodes were used to improve the rules; the four others were run once, at the end.

A short counts as found when one of the engine's passages covers at least half of it. "Chance" is
the same number of passages, of the same lengths, placed at random.

| | Shorts | Scouts found | Kept at the choice | In the finished clips |
|---|---|---|---|---|
| Tuning (LEGEND, InPower, Iced Coffee Hour, Theo Von) | 46 | 38 (chance 19.1) | 32 (13.2) | 23 (9.3) |
| Never seen (Sous Écoute, Investi, Chris Williamson, Mel Robbins) | 28 | 15 (9.2) | 11 (6.9) | 11 (5.4) |

- On episodes it has never seen, the engine picks what professionals picked **twice as often as
  chance**, not more. The tuning figures (2.5 times) flatter it.
- Both edges are rarely the same as the editors': on unseen episodes 10 starts and 5 ends out of 28
  fall within 5 seconds.
- For comparison, the published result of an open tool measured much the same way (other episodes,
  so not strictly comparable): 6 of 12 on unseen episodes, for a chance of 1.9.
- The engine gives far more clips than the shows published: 19 to 31 per unseen episode, against 4
  to 13. That is what mass clipping is for, and why a person goes through the wall.
- One tuning and one unseen episode each lost shorts that glue together lines from all over the
  episode (a trailer, a true-or-false series). The engine doesn't make those.
- One answer on an unseen episode pointed at the wrong sentences by a typing error, and lost a
  strong moment. It was left as it was. The code now checks that a moment contains its own hook.

## What the exam changed

- The same subject with another example is no longer a double.
- Passages that overlap reach the choice, marked as such, instead of vanishing.
- Cutters were cutting too short: they are told what people stay for, and to look again when two
  minutes come out at thirty seconds.
- An accusation stays only when the clip carries its proof, and the reviewer is told whom to check.
- A moment nobody answered about is listed with the ones left out.
- Rules that contradicted each other (lengths, questions as openings, swearing, lists) were settled.

These changes were made between the two halves of the table, so it can't show how much they helped.

## Not known

- Whether the clips do well once posted. Only publishing tells: the trial reels compare several.
- How it does on a live stream or a noisy event: only talk was tested end to end.
- The exam used YouTube's captions, which don't mark laughter or raised voices; the engine's own
  listening does.
