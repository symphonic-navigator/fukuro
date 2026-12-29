# Add a people

Use this when heroes shall come from a people of your own, when a people shall offer traits to choose from, or when players shall choose among several peoples.

## Files

| File | What you do there |
|---|---|
| `content/ancestries/<name>.yaml` | The people: size, speed, scores, traits, and what one can have instead |
| `content/racial-traits/<name>.yaml` | One trait each. Others can be used again: darkvision, keen senses and so on are in `packages/rules-data/content/racial-traits` |
| `scenes/<name>.yaml` | `chosen: { peoples: [...] }` at the hero whom the player makes |

## Steps

1. `pnpm new ancestry "Marshfolk"` writes one to start from. The traits are features of the kind `racial-trait`.

   ```yaml
   id: ancestry.marshfolk
   name: Marshfolk
   text: Quiet people with wet feet.
   size: medium
   speed: 30
   subtypes: [marshfolk]
   scores: { dex: 2, wis: 2, str: -2 }
   features: [feature.low-light-vision, feature.reed-walker]
   alternates:
     - { feature: feature.bog-lungs, instead: [feature.reed-walker] }
   look: { beards: 0.1, body: { height: { times: 0.95 }, weight: { plus: -0.2 } } }
   ```

   ```yaml
   id: feature.reed-walker
   name: Reed Walker
   text: +2 on Stealth checks.
   kind: racial-trait
   modifiers: [{ stat: skill.stealth, value: 2, type: racial }]
   ```

   ```yaml
   id: feature.bog-lungs
   name: Bog Lungs
   text: +2 on saves against poison.
   kind: racial-trait
   modifiers: [{ stat: save.fort, value: 2, type: racial, when: { tag: poison } }]
   ```

2. What is no feature has a field: `freeScore: true` (2 more on one score of the player's choice), `bonusFeats`, `bonusSkills` (points with every level).

3. `alternates` are traits one can have **instead** of others. `instead` names what goes: features of the people, or `free-score`, `bonus-feats`, `bonus-skills`. Two that take the place of the same thing never go together; the editor swaps them. `freeScores: 2` lets a trait raise two scores by 2. Humans have six of them: `packages/rules-data/content/ancestries/human.yaml`. To give one more to a people of the engine, see [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

4. Favored classes come with the people. `favoredClasses: 1` is the rule of the book and the default: each level in the class a hero begins with brings one more hit point or skill point. 0 leaves it out of your game. Ready-made heroes have it only if they say `favored: hp` or `favored: skill`.

5. Let the player choose: `chosen: { peoples: [human, marshfolk] }`. Without `peoples` the hero of the scene says it, and the page **People** only shows the traits. Traits of a hero written out in a scene: `traits: [feature.bog-lungs]`.

6. How they look, from the height to pointed ears: [shape-people-from-one-body.md](shape-people-from-one-body.md). The editor puts it on the hero as soon as the people is chosen, and leaves the sliders alone that somebody has moved.

7. In code: `birthright(content, ancestry, traits)` says what somebody has from birth. A trait that needs more than numbers has handlers like any feature: [the hooks](../authoring/README.md).

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/humans.test.ts apps/studio/test/making.test.ts    # in the engine
pnpm dev       # open the scene, press "Make the hero", and turn to "People"
```

## Pitfalls

- Do not take a trait out of `alternates` once there are saves: whoever had it gets the usual ones back.
- A text of a trait says what it does in this game, not in the rulebook. Leave out what the engine has no use for.
- `pnpm new` leaves `subtypes` empty. Spells and weapons that ask for a kind of creature (`target-is`) look there.
- Something that counts only on narrow or uneven ground has the tag `footing`. A check of a story says so itself: `tags: [footing]`.
