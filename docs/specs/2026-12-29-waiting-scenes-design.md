# Waiting scenes

Companions come up with things by themselves. One of them speaks up at every rest, the others show a sign, and no scene is lost before the story has overtaken it. Recipe: `docs/cookbook/let-companions-speak-up-at-rest.md`.

## Decisions

- **It belongs to the dialogue.** `wants-to-talk` says from when on and until when. Conditions are those of the rest of the story, so values between people decide with them.
- **The log remembers.** `wants-to-talk` is written down when the condition is met, `talk` or `too-late` ends it. There is no further state to save, and quests and conditions can ask for it.
- **The order:** the highest `urgent`, then whoever has waited longest. So everybody gets their turn.
- **One rest, one scene.** The setting `scenes-at-rest` changes the number. It counts evening and morning together. What the story starts itself does not count.
- **The rest has two halves.** `rest-begins` comes before the sleep, `rested` after it. Between them `resting` lies in the state of the game, so a save in the middle goes on where it was.
- **The page Camp says it before:** who will speak up, and who has something to say besides.
- **What one does at a fire is the game's.** The engine has the hook, not the cooking.

## Not in it

- Short rests. `kind` is there for them.
- Two companions who talk to each other while the player only listens, without an answer to pick: write a dialogue with `with` and lines of both.
- Food, and night watches.
