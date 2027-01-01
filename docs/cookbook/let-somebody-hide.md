# Light a scene, and let somebody hide in it

Use this for scenes in which one can sneak: lamps, dark corners, ambushes.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | `mood` or `light`, lamps among the `props`, `hides` for an ambusher |
| `content/racial-traits/<name>.yaml` | Only for new senses, or things that shine |

## Steps

1. Say how bright it is away from all lamps: `light: dark`, `dim`, `normal` or `bright`. Without it the mood decides. For a mood of your own: [add-to-the-lists.md](add-to-the-lists.md).

2. Put down lamps. Everything with a light in the picture is a light for the rules, too: as far as its picture shines it is bright enough to see, and as far again one step brighter than without it.

   <!-- from: scenes/night-at-the-well.yaml -->
   ```yaml
     - { asset: light.brazier, at: [13.6, 8.2] }
   ```

3. Let somebody lie in wait. The heroes roll Perception against Stealth as they come near. If nobody notices, the ambusher strikes first, and whoever suspected nothing misses the surprise round.

   <!-- from: scenes/night-at-the-well.yaml -->
   ```yaml
     - { key: look1, name: Lookout, hero: rogue 1, side: monsters, at: [8, 10], hides: true }
   ```

   `tell: <key of a secret>` gives them away to whoever finds that secret. Somebody who sits there as a chest: [disguise-somebody-as-a-chest.md](disguise-somebody-as-a-chest.md).

4. Let the party sneak up on somebody. `looks` is the point a creature looks at; without it, that is the middle of the scene. `absorbed: true` hears no steps, neither loud ones nor soft ones. Whoever stays behind its back can walk right up to it and strike first. What comes round to the front is seen.

   ```yaml
     - { key: stoker, monster: creature.skeleton, at: [12, 8], looks: [12, 14], absorbed: true }
   ```

5. By the rulebook an enemy knows at once whom they see. A game can give the party a moment to get out of sight, and stop time when enemies come in sight. Both are rules of the house, and off without these lines:

   ```yaml
   # game.yaml
   settings:
     time-to-notice: 2.2      # seconds from far away, half of it within 30 feet, none within 10
     stop-for-enemies: true   # once for each group: sneak up, strike first, or walk on
   ```

   With `time-to-notice` an eye stands over the head of every enemy in sight. It is closed as long as they know nothing, and fills while they look at somebody. Half full they come to look, and are on their guard: they are no longer surprised. Full, the fight begins. `stop-for-enemies` only stops for enemies who do not know of the party. At "Strike first" the player chooses who, at whom and with what: the plate offers every attack, charge, maneuver, spell and device that works against that enemy from there, each with its chance. Against somebody who has noticed nothing that is one action, so a charge goes no further than the speed. Only heroes who can do something are offered, and if nobody can, "Strike first" is not there at all. Whoever is too far away for a charge may first run a few steps to a better place, as long as nobody would notice: `approach` in `packages/crpg/src/approach.ts` tries the real walk out in a world of its own, with the eyes, the ears and the patrols of everybody around, and refuses it if a die would have to decide. Before a fight nobody counts squares, so this costs no action. What needs a whole turn, such as a full attack, is named but not offered. Chosen in the bar before the fight, it opens with a single attack and is ready with the next turn. There is nothing to list for it: a new weapon, spell or ability is offered by itself as soon as it harms and reaches. The choice is made in `openersAgainst` in `apps/studio/src/game/commander.ts`; `Plan` in `apps/studio/src/story/strike.ts` says what is meant first. Players can switch the stop off for themselves.

6. Give a creature eyes for the dark, or a light of its own, with a rule in one of its features:

   ```yaml
   id: feature.glowing-skin
   name: Glowing Skin
   text: It shines like a torch.
   kind: racial-trait
   rules: [{ rule: sheds-light, set: 20 }]
   ```

   `darkvision` takes feet, `low-light-vision` takes `true`. How such a light looks, and how a spell or a story gives one: [let-somebody-carry-a-light.md](let-somebody-carry-a-light.md).

7. A game changes the numbers with `settings` where it calls `act`:

   | Setting | Usually | Meaning |
   |---|---|---|
   | `sight` | 60 | How far one sees somebody who doesn't hide, in feet. In dim light half of it |
   | `backs` | true | Outside of a fight, nobody sees behind themselves |
   | `steps`, `sneaking`, `fight` | 15, 30, 120 | How far one can be heard, along the ways and not through walls. A closed door muffles |
   | `sure` | 0 | `time-to-notice` in the settings of a game |
   | `sighting` | false | `stop-for-enemies` in the settings of a game |
   | `ambush` | 25 | From how far away an ambusher strikes |

   `sneaking` is further than `steps` because it only gives a guard the right to a roll.

## Check

<!-- from: apps/studio/test/nightwatch.test.ts -->
```ts
  expect(t.events.find((e) => e.type === 'noticed')).toMatchObject({ by: expect.stringMatching(/lookout/), ambush: true })
```

```sh
npx vitest run packages/world/test/senses.test.ts packages/crpg/test/meet.test.ts packages/crpg/test/sneaking.test.ts apps/studio/test/nightwatch.test.ts apps/studio/test/meeting.test.ts apps/studio/test/sneaking.test.ts
```

In the Studio, press **Sneak** (V): the heroes crouch, and the ground says what sneaking is worth there, for whoever of them is most easily noticed.

| Ground | Means |
|---|---|
| no color | Nobody sees or hears that far |
| green | The dice that lie are good enough |
| yellow | Somebody has yet to roll. The line at the top has the chance |
| red | In full view, where no roll helps, or the dice that lie are not enough |

The line at the top is about the square the player points at, or else the one the hero stands on. It names the enemy, the reason (dim light, cover, ears) and the numbers. Over each enemy in sight stands how the dice compare. The dice fall on the table when they are thrown, with their slips, and everything is in the log. All of it comes from `spotsFor`, `standings` and the event `crept` in `packages/crpg/src/meet.ts`, so a new light, a new bonus to Stealth or a new sense shows up by itself. The words are in `apps/studio/src/story/sneaking.ts`. How they crouch: [make-a-movement.md](make-a-movement.md).

## Pitfalls

- In the dark nobody without `darkvision` sees anything, the guards neither. Give them a lamp.
- Goblins, orcs and the dead see 60 feet in the dark. Between them and a sneaking hero there has to be something.
- Whoever lies in wait shows no dice, no numbers and no colored ground, or the ambush would be none.
- Dice are kept for a minute. Walking to and fro in front of a guard gives no second chance.
