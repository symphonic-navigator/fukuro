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

   On screen the word is always **species**. In files it is `ancestry` and `peoples`.

3. `alternates` are traits one can have **instead** of others. `instead` names what goes: features of the people, or `free-score`, `bonus-feats`, `bonus-skills`. Two that take the place of the same thing never go together; the editor swaps them. `freeScores: 2` lets a trait raise two scores by 2, and `bonusFeats: 1` brings one more feat at the beginning. Humans have six of them: `packages/rules-data/content/ancestries/human.yaml`. To give one more to a people of the engine, see [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

   A choice between two things a people can be good at. Who takes it has one more feat, sees nothing in the dark, and is only half as quiet:

   ```yaml
   features: [feature.darkvision, feature.reed-walker]   # +4 on Stealth
   alternates:
     - { feature: feature.dry-feet, instead: [feature.darkvision, feature.reed-walker], bonusFeats: 1 }   # +2 on Stealth
   ```

   A trait can ask what it is for. It stands among `features`, and the page **Species** asks about it. Until it is answered, the page stays open. In a scene the answer stands behind a colon: `traits: [feature.old-songs:daze]`. Without one the first counts.

   ```yaml
   id: feature.old-songs
   name: Old Songs
   text: One cantrip of your choice, as often as you like.
   kind: racial-trait
   asks:
     daze: { name: Daze, text: "..." }
     light: { name: Light, text: "..." }
   on:
     actions.listing: { handler: offer-chosen, params: { action: action.old-song-$choice } }
   ```

   Each answer needs its action: `content/actions/old-song-daze.yaml` with `like: action.daze`, `provokes: true` and a `save: { dc: ... }` of its own if Daze has a save. Whoever has no class that casts has no other number for it.

4. Favored classes come with the people. `favoredClasses: 1` is the rule of the book and the default: each level in the class a hero begins with brings one more hit point or skill point. 0 leaves it out of your game. Ready-made heroes have it only if they say `favored: hp` or `favored: skill`, or if the game gives it to the whole party: `favored-class` in [set-the-pace-of-levels.md](set-the-pace-of-levels.md).

5. Let the player choose: `chosen: { peoples: [human, marshfolk] }`. Without `peoples` the hero of the scene says it, and the page **Species** only shows the traits. Traits of a hero written out in a scene: `traits: [feature.bog-lungs]`.

   **Subspecies** are peoples with the same `kin`, which is the name of the species. On the page **Species** only that name stands in the list; a press unfolds what is below it. The name of the species is left out there, so "Marshfolk of the Reeds" is called "Of the Reeds". If a scene offers only one of them, it stands there by its full name.

   ```yaml
   id: ancestry.marshfolk-reeds
   name: Marshfolk of the Reeds
   kin: Marshfolk
   size: medium
   speed: 30
   ```

6. How they look, from the height to pointed ears: [shape-people-from-one-body.md](shape-people-from-one-body.md). The editor puts it on the hero as soon as the people is chosen, and leaves the sliders alone that somebody has moved.

7. Ears, a tail and eyes that only they have. `looks` is the same for all of them, and the editor does not ask about it. Of each list in `choices` (`ears`, `tail`, `iris`, `pupil`, `eyeGlow`) the player takes one; strangers have one of them. `eyes` are the colors they come in.

   ```yaml
   look:
     looks: { iris: infernal, pupil: cat }
     eyes: ["#d9a02a", "#4f9a6a"]
     choices: { ears: [cat, cat-tufted, cat-folded], tail: [cat-sleek, cat-bushy] }
     painted: "marsh person (human face, cat ears on top of the head, a cat tail)"
   ```

   Scales: `choices: { scales: [throat, temples] }` and `looks: { scaleColor: "#35703a" }`. Then the editor has the rows **Scales** and **Color of scales**. A feature can say the same about whoever has it, such as the bloodline of a dragon: [say-what-things-look-like.md](say-what-things-look-like.md).

   Skin and hair: `skins: ["#6e6864", "#3f3b3a"]` are the only skins they come in, `hairs: [...]` stand before the usual colors of hair. The first of each is the usual one.

   Cracks in the skin, as in dry clay: `choices: { cracks: [deep, fine] }`, and `cracks: ["#ff6a1e", none, "#4fb6e0"]` for what glows in them. `none` is cold. Then the editor has the rows **Cracks** and **Glow in the cracks**. The skin gets dull and dry with them, and the white of the eyes dark.

   Every player can choose the pupils of a cat and eyes that glow (`eyeGlow: none` or `glowing`), whatever the people. Chance picks neither. Eyes of a people whose iris is `infernal` glow from the start, and the player can put them out. If that is not for your people, say so: `looks: { pupil: round, eyeGlow: none }` takes the choice away.

   Animal ears take the place of the human ones. Ears and tail have the color of the hair. `painted` is what a painter of portraits is told; without it that is the name of the people, which no painter knows.

8. Something they can do goes into a trait with `resources` and `actions`. This one sends an enemy one square back, twice a day:

   ```yaml
   # content/racial-traits/tail-slap.yaml
   id: feature.tail-slap
   name: Tail Slap
   text: Twice a day, as a swift action, pushes an enemy within reach one square back. A Reflex save helps against it.
   kind: racial-trait
   resources: { tail-slap: { max: 2, per: rest } }
   actions: [action.tail-slap]
   ```

   ```yaml
   # content/actions/tail-slap.yaml
   id: action.tail-slap
   name: Tail Slap
   text: Pushes an enemy one square straight back, unless a Reflex save helps.
   cost: swift
   target: { kind: creature, who: enemies, range: touch }
   uses: tail-slap
   save: { type: ref, dc: "10 + floor(level / 2) + mod.dex", effect: negates }
   handler: push
   params: { feet: 5 }
   ```

   `push` refuses whoever is more than one size larger, and whoever has a wall behind them. Fire, pits and traps get whoever lands in them.

9. In code: `birthright(content, ancestry, traits)` says what somebody has from birth. A trait that needs more than numbers has handlers like any feature: [the hooks](../authoring/README.md).

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/humans.test.ts apps/studio/test/making.test.ts    # in the engine
pnpm dev       # open the scene, press "Make the hero", and turn to "Species"
```

## Pitfalls

- `choices` and `looks` name kinds that the engine can draw. `pnpm check` says which there are. A new kind: [make-a-movement.md](make-a-movement.md).
- Do not take a trait out of `alternates` once there are saves: whoever had it gets the usual ones back.
- A text of a trait says what it does in this game, not in the rulebook. Leave out what the engine has no use for.
- `pnpm new` leaves `subtypes` empty. Spells and weapons that ask for a kind of creature (`target-is`) look there.
- Something that counts only on narrow or uneven ground has the tag `footing`. A check of a story says so itself: `tags: [footing]`.
