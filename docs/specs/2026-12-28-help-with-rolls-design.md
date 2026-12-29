# Help with a roll in a conversation, and another roll after it

*2026-12-28, built 2026-12-29. Everything the party can do for a roll, on or off with one press, and a point that buys another roll. Marked **(call)**: a decision made while building; change it if you disagree.*

How to use it: `docs/cookbook/help-with-a-roll.md`.

## The idea

Whoever picks an answer with a roll sees the die, and beside it what could help: who does it, how long it lasts, what it costs, and what it adds to the chance. One press switches it, one press takes the best of everything. After a failure the same window asks whether to roll again.

## Decisions

- **Nobody keeps a list.** Whatever makes the bonus of this very check grow is found by doing it once on a copy of the world. A spell that somebody adds tomorrow is there tomorrow.
- **The same is what does not add up.** Of several that would only count once, the strongest is shown, and the cheaper of two equally strong ones. The window names the others.
- **Cheaper** is: free, then what a night brings back, then what is gone for good. Then the lower spell, the cheaper thing, and whoever has more left. **(call)**
- **What is free counts by itself**, and the chance in the list of answers has it already. Nobody should press Guidance before every sentence. **(call)**
- **What a die decides is no help.** Nobody could promise it. **(call)**
- **Only what is carried** helps, and only whoever is there.
- **Nothing is spent before the die falls.** Trying things out changes nothing, and going back is free.
- **Best odds** is the cheapest choice that no other one beats. It leaves out what is needless, what somebody would mind, and what has a bad side.
- **The window opens only if there is something to decide**: a help that costs something, or several who can roll. **(call)**
- **Somebody can mind it.** A check names tags they would notice; the story answers with a condition. The validator says if nobody does.
- **Another roll counts, even if it is worse.** That is the optional rule. Once it is rolled, the first one never happened: conditions, quests and the log know one roll.
- **What has helped stays** for the next roll, and more can be added.
- **No offer without hope**: if even a 20 with every help is too little, nobody is asked for a point.
- **Off by default**, both. The demo game has them, with points the whole party shares.

## The proof

`pnpm story check` tries each roll without help, and with all of it only where nothing else could win. `noticed` is followed both ways where a quest depends on it, not for a line that is only said. Another roll adds nothing, because success and failure are both followed anyway.

## Left out on purpose

- Aid another, helps that throw two dice, and helps from somebody outside the party.
- Spells against the one who listens. That is an answer of the story.
- Inspire Competence waits for a bard. It would need no line here.
- The question of the handler `reroll` stays as it is; it belongs to features, not to these points.
