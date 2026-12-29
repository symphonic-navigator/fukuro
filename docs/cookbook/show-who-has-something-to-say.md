# Show who has something to say

Use this when the player shall see from afar that somebody has something important to say: a speech bubble over their head, from when you want until when you want. For companions who come up with things by themselves at a rest: [let-companions-speak-up-at-rest.md](let-companions-speak-up-at-rest.md).

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The dialogue, with `speech-bubble` |

## Steps

1. Say it at the dialogue. This innkeeper has a bubble until the party has heard about her cellar:

   <!-- from: stories/tavern/innkeeper.yaml -->
   ```yaml
   speech-bubble: { when: { quest: quest.dry-cellar, is: unknown } }
   ```

   | Field | Meaning |
   |---|---|
   | `when` | The bubble is there as long as this is met. Without it, from the beginning on |
   | `until` | It is gone as soon as this is met |
   | `over` | Characters who show it. Without it, the `voice` of the dialogue |

   One of `when` and `until` is needed. Every [condition](../authoring/story.md) works. Best is the state of a quest: then there is nothing to switch off by hand.

2. Two people who lead to the same talk, such as two who both want to come along, share one bubble. Talking to either of them has to lead to that dialogue, with `preflight` and `redirect`: [change-a-dialogue-from-outside.md](change-a-dialogue-from-outside.md).

   ```yaml
   speech-bubble: { when: { quest: quest.find-a-friend, is: [unknown, active] }, over: [character.one, character.other] }
   ```

## Check

- `pnpm story check stories/<name>` finds nothing. `bubble-over-nobody` means that it has neither `voice` nor `over`, `bubble-leads-elsewhere` that talking to that person never comes to this dialogue.
- `npx vitest run packages/story/test/bubbles.test.ts`
- `pnpm dev`, press Play, and look over their heads. `scenes/dry-cellar-tavern.yaml` shows one.

## Pitfalls

- A bubble says "important". Over everybody it says nothing.
- Nobody who is dead, gone or hostile has one, and nobody who would not answer right now.
- It is computed, and in no save. Change the condition, and old saves follow.
