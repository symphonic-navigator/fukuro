# Let the party help with a roll in a conversation

Use this when a spell, a potion or a companion should help before a roll, with one press, or when a failure should be rolled once more for a point. Also when a spell of yours should turn up there, when a check allows no help, or when somebody minds being enchanted.

Both are off. The rulebook allows the help, but asks the player to think of it. Rolling again is an optional rule. A game switches them on.

## Files

| File | What you do there |
|---|---|
| `game.yaml` | `settings`: `help-with-rolls` and `rerolls` |
| `stories/<name>/…` | `help`, `why-no-help`, `notices`, `again` in a `check`, and the effect `reroll-point` |
| `content/…` | Nothing. Spells, abilities and potions are found by what they do |
| `packages/crpg/src/help.ts` | The rules: what helps, what counts as the same, what is worth it |
| `packages/crpg/src/points.ts` | The points |
| `apps/studio/src/parts/talk.tsx` | The window. A game can [replace it](replace-a-page.md) |

## Steps

1. Switch it on for the whole game:

   <!-- from: game.yaml -->
   ```yaml
   help-with-rolls: true
   rerolls: { name: Hero points, most: 3, begin: 1, each-level: 1, shared: true }
   ```

   Each works without the other. From now on an answer says `50% up to 75%`, and picking it opens a window if there is something to decide: a help that costs something, or several who can roll. Otherwise the die falls at once.

   | Field of `rerolls` | Default | What it says |
   |---|---|---|
   | `name` | `Hero points` | What they are called |
   | `most` | `3` | More than that nobody can have |
   | `begin` | `1` | So many at level 1 |
   | `each-level` | `1` | So many more with every level |
   | `shared` | `false` | The party has them together, by the level of the main character. Without it everybody has their own |

   The second roll counts, even if it is worse. A failure that was rolled again never happened: conditions, quests and the log only know the last roll.

2. A spell, an ability or a potion needs nothing. It is there if it makes the bonus of this very check grow. The rules find that out by doing it once on a copy, so scripts work too:

   <!-- from: packages/rules-data/content/spell-effects/eagles-splendor.yaml -->
   ```yaml
   modifiers: [{ stat: score.cha, value: 4, type: enhancement }]
   ```

   | What | Then |
   |---|---|
   | It costs nothing, such as an orison | It counts by itself, and the chance in the list has it already |
   | Several do the same | Only the strongest shows. Equally strong: the cheaper one. The window names the others |
   | Two bonuses of one type | They do not add up, so they are "the same". Nobody has to write that down |
   | A die has a say in it, it harms, or it works only in a fight | It is left out: nobody could promise it |
   | Somebody else has the potion, or it lies in a chest at home | Potions come out of the bag for whoever rolls. What is stored helps nobody |

   Nothing is spent while the player tries things out. With the roll it is really done, and what lasts goes on.

3. Something for one roll only ends itself after the check. This is Guidance, which is for skills but not for a bare ability:

   <!-- from: packages/rules-data/content/spell-effects/guidance.yaml -->
   ```yaml
   check.after: { handler: end-feature, when: { tag: skill } }
   ```

4. A check can say no, and why:

   ```yaml
   check: { skill: diplomacy, dc: 21, success: heard, failure: silence, help: none, why-no-help: The voice wants to hear you alone. }
   ```

   `again: false` forbids another roll. The two do not depend on each other.

5. Somebody can mind it. `notices` has tags of what they would notice. Such a help is marked with an eye, is never on by itself, and **Best odds** leaves it out:

   <!-- from: stories/tavern/innkeeper.yaml -->
   ```yaml
   check: { skill: diplomacy, dc: 15, success: deal, failure: no-deal, critical-success: deal-and-bottle, critical-failure: never-means-never, notices: [magic] }
   ```

   The story answers with a condition, in the node of a success and of a failure alike. If nobody asks, the check of the story says `nobody-minds`:

   <!-- from: stories/tavern/innkeeper.yaml -->
   ```yaml
   - { id: smelled-it~5j0jtd, text: "And whoever is humming a prayer behind you: I can hear it. It was a nice prayer.", when: { happened: check, with: { check: haggle~m1b8zr, noticed: true } } }
   ```

   | Tag | What has it |
   |---|---|
   | `magic` | Spells, scrolls and wands |
   | `spell`, `device`, `potion`, `ability` | What it is |
   | `transmutation`, `mind-affecting` and so on | School and descriptors of the spell |
   | your own | The `tags` of the action |

6. The story gives a point, for all or for one, never more than `most`:

   ```yaml
   effects: [{ do: reroll-point }]
   effects: [{ do: reroll-point, with: { count: 2, character: character.ann } }]
   ```

7. A game with a conversation page of its own draws the window from `data.roll`. As long as it is there, it stands in the place of the answers, and `orders.help`, `helpBest`, `hand`, `throw` and `back` belong to it. `<RollQuestion>` from `@fukuro/game/ui` keeps the light of a controller inside. `apps/studio/src/parts/talk.tsx` is the example.

## Check

```sh
npx vitest run packages/crpg/test/help.test.ts packages/story/test/help.test.ts apps/studio/test/rolling.test.ts
pnpm story check <folder>    # what can only be won with help counts as winnable
```

A playthrough does everything that helps with `helped: true`:

<!-- from: stories/tavern/playthroughs.yaml -->
```yaml
- { talk: character.innkeeper, choose: [ask-cellar~jwd1lf, promise~igbmam, haggle~m1b8zr], rolls: [19], helped: true }
```

## Pitfalls

- A page of a game that ignores `data.roll` has no way on once the window should be open. Leave both switches off, or draw it.
- `pnpm story check` does not try every choice of helps, only none and all.
- A high DC that only help can reach shuts out parties without a caster. The die may still show a 20 for them, but 20 and a small bonus can be too little.
- Do not write "this is the same as Guidance" anywhere. Give both bonuses the same `type`, and the rules know.
- Heroes who enter the game above level 1 begin with the points of all their levels.
- With `dice: fixed` another roll has a result of its own, and the first is the one it has always been.
