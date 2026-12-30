# Play a story in the Studio

Use this when people of a story shall stand in a scene, so that one can walk around, click them, talk and fight.

## Files

| File | What you do there |
|---|---|
| `stories/<name>/*.yaml` | The story: [start-a-story.md](start-a-story.md) |
| `stories/<name>/host.ts` | Three lines, so that `pnpm story check` plays with the people of the scene |
| `scenes/<scene>.yaml` | Who stands where, and which things can be looked at |
| `stories/<name>/hooks.ts`, `words.ts` | Only for code: they export `hooks` ([recipe](add-a-story-hook.md)) and `words` ([recipe](add-a-story-effect.md)) |

`stories/tavern` with `scenes/dry-cellar-tavern.yaml` is a small, complete example.

## Steps

1. `settings.yaml` of the story says where the host is:

   ```yaml
   host: ./host.ts
   who-rolls: player
   ```

2. `host.ts` names the scene. `parties` are other groups of heroes that the validator plays the story with. The story has to be solvable for each of them. If the story goes on in other scenes, name them in `also: ['mill']`: then the validator meets their people too.

   <!-- from: stories/tavern/host.ts -->
   ```ts
   export const { host, casts, definitions } = sceneHost(import.meta.url, 'dry-cellar-tavern', { parties: { alone: ['fighter 1'] } })
   ```

3. The scene names its story, the characters and the things. In the Studio: **Story** in the panel of the scene, **In the story** in the panel of a creature, **Of the story** in the palette.

   ```yaml
   name: The Dry Cellar
   story: tavern
   size: [20, 15]
   creatures:
     - { key: pell, hero: rogue 3, at: [12, 10] }
     - { key: crumb, character: character.dog, monster: creature.dog, name: Crumb, at: [16, 3] }
     - { key: fat-rat, character: character.fat-rat, monster: creature.dire-rat, name: Fat rat, away: true, at: [18, 9] }
     - { key: fast-rat, belongsTo: fat-rat, monster: creature.dire-rat, name: Fast rat, at: [18, 10] }
   spots:
     - { key: straw, name: Straw heap, at: [15, 2], opens: dialogue.straw }
   ```

   | Field | Meaning |
   |---|---|
   | `character` | Who this is in the story. Without a `side` they are bystanders and fight only when the story turns them hostile. Heroes go around whoever is no enemy, and past them where there is no other way, so nobody locks the party in |
   | `away: true` | Comes later, with the effect `{ do: arrive, with: { character: … } }`. From another scene: `with: { character: …, in: this-scene }` |
   | `belongsTo` | Comes, goes and fights with somebody else, and needs no character |
   | `spots` | A golden mark on the floor. `opens` is a dialogue with `thing: true`, or a `place.…`. It shows only while the story has something to say there |

   Music, a landscape and doors that follow the story: [add-music-to-a-scene.md](add-music-to-a-scene.md), [design-a-place.md](design-a-place.md). Voices: [give-a-story-voices.md](give-a-story-voices.md).

4. A fight out of a conversation is an effect of an option, and `then` says how it goes on:

   ```yaml
   effects: [{ hostile: character.fat-rat }, { start: fight, with: { against: character.fat-rat } }]
   then: { won: quiet-now, lost: end }
   ```

   A won fight ends by itself after a moment. After a defeat the player decides.

5. Somebody who stands in the scene comes along with an effect of an option. A choice between two is two such options. What a quest waits for is `in-party`:

   ```yaml
   effects: [{ do: join, with: { character: character.brana } }]
   ```

   ```yaml
   done: { any: [{ in-party: character.brana }, { in-party: character.kit }] }
   ```

   They walk along from the first step. If the player has split the party up, they go with those who are still together, or with the selected hero.

   Who can no longer be asked, needs a way out: a `lock-outs` entry of the quest says why it cannot be done any more.

## Check

```sh
pnpm story stamp stories/<name>
pnpm story check stories/<name>               # every quest proven for every party
npx vitest run apps/studio/test/story.test.ts # scene and story fit together
pnpm dev                                      # open the scene, press Play
```

## Pitfalls

- The validator plays every combination of what can be true. Every further character with fates of their own multiplies the work: use `belongsTo` for a pack, and few `groups`.
- `lost: end` means there is no going on after a defeat: the player can only fight again or go back to before the fight. Any other node offers "Live with it".
- An option whose check nobody in a party is trained for can never be chosen by them. The check says so.
- Whoever has said nothing about their `side` and has no `character` is a monster. A story then has them standing around as nobody it knows.
- Of all actions that a story can `start:`, the Studio shows dialogues, fights, shops and [sequences](show-a-sequence.md). Others are skipped with a notice and count as their first outcome.
- During a conversation everything happens on a copy. A saved game begins the open conversation anew.
