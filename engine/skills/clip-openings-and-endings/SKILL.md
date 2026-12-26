---
name: clip-openings-and-endings
description: Choosing the exact first and last words of a clip, and what goes in between
agents: clip_cutter
---

**The first sentence**
- Someone who arrives by accident must understand it, and want the next one. Read it alone, out loud, with nothing before.
- It names its subject. "He told me it was over" loses people; "Mon père m'a dit que c'était fini" doesn't. When the right sentence starts on he, it, they, that or there, start one sentence earlier, or later where the name comes back, or let the title name it.
- Short: twelve words or fewer, when there is a choice.
- Cut the run-up inside the sentence with `first_words`: half of professional clips start that way, without the "So", "Et donc", "En fait". From "Donc en fait moi ce que je pense c'est que les banques nous mentent", keep from "les banques". Only where what remains is a whole sentence that means the same thing.
- If the start confuses, go a little earlier. If it is clear but slow, go later. Don't make it louder.

**The last sentence**
- This is where automatic clips fail most: half of them stop before the point. Find the payoff first, and read what comes after it. If the figure, the answer, the laugh or the line that sums it up is there, keep it.
- The best last line is the punchline, the verdict, or what to do instead; short too, ten words or so. When there is a choice, not a sentence that goes on for thirty.
- Then stop. The sentence after the point weakens it: "voilà", "so yeah", "you know what I mean", a second example, a new subject. One exception, always: when that sentence corrects or softens what was just said, it stays.
- Don't stop on a question (a "right?" or "tu sais?" after the point isn't one, but it can go), on "and", "but", "because", "de", "que", on a list half given, or on a voice still going up.
- With `last_words` you can stop inside a sentence when it carries on into something else and what is kept is a finished thought.

**In between**
- Professionals keep about a minute out of nearly two: four cuts or so, each taking out from two seconds to a quarter of a minute. Drop what repeats, a detour, a false start, a second example that adds nothing, an aside to someone in the room. Keep the "because", the scene, the figure, the objection and its answer, the reaction: that is what people stay for. When every sentence counts, no cut at all is just as good.
- Leave after a finished sentence, come back on the first useful word. To take a stumble out of the middle of a sentence, make two parts of it: one that stops before it (`last_words`), one that starts after (`first_words`).
- After a cut, the next sentence must follow from the one before. Read the join: if a viewer would hear a jump in the thinking, put the sentence back.
- A comma where you stop isn't a reason to go on: the text is written by a machine, and only the voice and the thought decide. What counts is that the sentence is whole.
- A sentence the machine garbled, whose words make no sense together, isn't used. If the point is in it, the clip can't be made well: say so in `why`, or build it on another line.
- One idea. Pieces of two different ideas glued together lose people; two answers go together only when they answer the same kind of question. Past seven cuts, the moment starts or ends in the wrong place.
- Never drop the word that changes the meaning: "sometimes", "in my case", "unless", "je pense que", "à l'époque". Never join a question to another question's answer. Someone who was there must recognise what was said.
- `opens_with` wins nothing by itself, and a line that can't be understood alone loses people. Keep it for a start that is needed and slow: a line of three to eight seconds, clear to someone who knows nothing, that raises a question the clip answers.

**Length**
Inside the limits of the request, what the idea needs. Half of professional clips last between 40 and 90 seconds, and the longest, 100 to 150, do a little better than the others, because strong stories are given the time. The usual mistake is to cut too much: when two minutes of good talk come out at half a minute, look again at what you took out. Never shorten a story that holds; never keep a minute for an idea that takes twenty seconds. Over the limit, drop the second example before you touch the point.
