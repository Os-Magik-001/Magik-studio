# The Director's training set

`frames.json` holds frames of the studio's own shoots (talking heads, interviews, people walking, hands at work, food, products, places), each labelled by hand with:

- the shot's size: `ecu` `cu` `mcu` `ms` `mws` `ws` `ews`, by where the frame's bottom falls on the body (the chin, the neck, the chest, the waist, the knees, the feet, or a person small in the place);
- what the shot is of: `person`, `hands`, `object`, `place`.

With each label it keeps what the Director's on-device models read on that frame at 360 px wide: the face box, the pose's key points, the hands and the detected objects. No pictures and no names are kept. Frames whose id ends in `-crop-cu` or `-crop-mcu` are tighter shots cut from real ones at the neck or the chest, so close sizes are covered too.

`../trained.test.ts` scores the recognition (`recognize.ts`, `vision.ts`) on this set. Its floors are the scores reached when it was trained, so a change that loses ground fails the tests.

## Trained 2026-12-14

183 frames from 24 shoots (116 real, 67 crops).

| | Before | After |
|---|---|---|
| People, real frames: exact size | 56% | 74% |
| People, real frames: within one size | 82% | 92% |
| Everything: exact size | 63% | 75% |
| Everything: right subject | 90% | 92% |

Held out by shoot (trained without it, tested on it): 78% exact and 95% within one size on people.

What changed:

- A person's size is counted in head heights from the top of the head to the frame's bottom, the way a camera operator reads it: a desk or a slightly high phone no longer turns a wide shot into "waist up".
- When the face is too small or hidden, the head's size comes from the body: shoulders 1.36 heads wide, nose 0.72 head above the shoulders, ears 0.56 head apart (measured on frames where both read). Not trusted when the shoulders lean more than 25° (someone lying back).
- Tables, ovens, sinks and other surfaces the detector boxes the whole frame with are never taken for the thing a shot is of.
- Known limit: gloved hands aren't seen by the hand model. The Director says "I don't see the hands yet" but doesn't hold the take back.

## Adding frames

`node scripts/director-train.mjs` (run it alone for the steps): stills from new footage, contact sheets to label, the models on them, the crops, then `save`. Run `node --test src/lib/director/` and raise the floors in `trained.test.ts` when the scores go up.
