# Say what things look like

Use this when a weapon, spell, class, people or creature of yours shall have its own figure, sign, picture or voice, or when your game wants its own ready-made heroes. All of it stands in the definition itself. The rules carry it along and never read it.

## Files

| File | What you do there |
|---|---|
| `content/**/*.yaml` | `glyph` and `look` in the definition. In the engine: `packages/rules-data/content` |
| `content/heroes/<name>.yaml` | Somebody ready-made, for every level |
| `content/hero-kinds/<name>.yaml` | A way to begin for whoever makes a hero of their own: [let-the-player-make-a-hero.md](let-the-player-make-a-hero.md) |
| `apps/studio/src/look-check.ts` | Says which words can be drawn. `pnpm check` asks it |

## Steps

1. Give it a sign. `glyph` is the name of a symbol, for features, actions, classes and paths, slots, kinds of damage and schools. The names are in `packages/ui/src/glyphs.ts`; a new one: [add-a-symbol.md](add-a-symbol.md).

   ```yaml
   # content/actions/let-the-storm-go.yaml
   glyph: bolt
   ```

   An action without one gets a sign from its damage, its healing or its school.
2. Say how it looks with `look`. Every kind has its words:

   | Kind | Words | Example |
   |---|---|---|
   | `item`, a weapon | `held`: what a figure has in hand, such as `sword`, `greataxe`, `crossbow`, or `nothing` for a glove | `{ held: falchion }` |
   | `item`, a shield | `held`: `round`, `heater` or `tower` | `{ held: tower }` |
   | `item` | `picture`: the picture in the bag, if the item has none with its own name | `{ picture: gloves }` |
   | `item`, a weapon, armor or shield | `sounds`: what it sounds like: [make-steps-and-blows-heard.md](make-steps-and-blows-heard.md) | `{ sounds: metal }` |
   | `slot` | `picture`: what lies there if nobody has drawn the item | `{ picture: gloves }` |
   | `feature` of kind `item-property` | `glow`: the color of the weapon | `{ glow: "#ff8a3a" }` |
   | `feature` with the rule `sheds-light` | `light`: the color of the light it gives: [let-somebody-carry-a-light.md](let-somebody-carry-a-light.md) | `{ light: "#fff1cf" }` |
   | `feature` | `counts`: a word for the figure of whoever has it, with how many of them they have. For figures drawn in code: [announce-a-blow.md](announce-a-blow.md) | `{ counts: candles }` |
   | `class` | `outfit`, `cloth`, `trim`: what people with sliders wear. `robe`, `hat`, `cloak` and the rest are for simple figures | `{ outfit: leather, cloth: "#5a3a22" }` |
   | `feature`, also a line of its `asks` | `looks` and `choices`, as for an `ancestry` below, for whoever has the feature and as long as they have it. What a hero has chosen in the editor goes before it | `{ looks: { claws: "#2a211c" } }`, `{ choices: { scales: [temples, throat] } }` |
   | `ancestry` | `beards`: the share of men who have one. `body`: [sliders](shape-people-from-one-body.md), each with a number, or `{ times, plus }` to push what is there. `looks`: what all of them have: `iris`, `pupil`, `eyeGlow`, `scaleColor`, `scaleSheen` (`plain` or `metal`), `claws` (their color). `eyes`, `skins`, `hairs`: the colors they come in. `cracks`: what glows in cracks of their skin, colors or `none`. `choices`: `ears`, `tail`, `iris`, `pupil`, `eyeGlow`, `cracks` (`fine`, `deep`) and `scales` (`temples`, `throat`, `stardust`, `one-side`), a list each to choose from. Without a list for the eyes the player has everything but the pupils of a goat. `painted`: what a painter of portraits is told | `{ beards: 0.1, body: { height: { times: 1.06 } }, looks: { pupil: cat }, choices: { tail: [cat, fox] } }` |
   | `creature` | `asset`: the figure, and whatever that figure knows. `voice`: who calls out in a fight. `steps`: what its feet sound like, such as `paws`. `cries`: what it screams when it [burns](let-somebody-burn-in-a-cartoon.md) | `{ asset: figure.beast, kind: wolf, fur: "#2b2624" }` |
   | `ground` | `like`: the paint, such as `water` or `fire`. `color`. `sign`, `signColor`: another one over it. `steps`: what feet in it sound like, such as `mud`. `arrives`: a flash and the sound `ground-<word>` when it appears. `ends: burnt`: whoever dies there [burns as in a cartoon](let-somebody-burn-in-a-cartoon.md). [paint-the-ground.md](paint-the-ground.md) | `{ like: oil, color: "#3a2a12" }` |
   | `hero-kind` | `outfit`, `cloth`: what the new hero begins with | `{ outfit: traveller, cloth: "#2f4f43" }` |

   A creature without `look` looks like the one it is `under`, or else like a plain figure for its type.
3. Give your game its own people. `pnpm new hero "Ada"` writes one to start from. Lists by level say what comes when, so one file is good for every level. In a scene: `hero: ada 3`.

   ```yaml
   id: hero.ada
   name: Ada
   text: Never misses, never says why.
   ancestry: ancestry.human
   class: class.fighter
   scores: { str: 13, dex: 16, con: 14, int: 12, wis: 12, cha: 8 }
   freeScore: dex
   choices:
     bonus-feat: { 1: [feature.improved-initiative], 2: [feature.combat-reflexes], 4: [feature.great-fortitude] }
     weapon-training: { 5: [feature.weapon-training-bows] }
   feats: { 1: [feature.dodge, feature.toughness], 3: [feature.iron-will] }
   raised: { 4: [dex] }
   skills: [climb, swim]
   equipment:
     - { item: item.shortbow }
     - { item: item.studded-leather, until: 2 }
     - { item: item.breastplate, from: 3 }
   looks: { figure: figure.person-woman, hair: "#8a3b1c", outfit: leather }
   ```

   Whoever has the name of a ready-made hero looks like them, unless the scene says otherwise. That is how old saves keep their faces.
4. Change what the engine says, without a copy: `change: item.falchion` and `look: { held: greatsword }`. More: [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

## Check

```sh
pnpm validate     # ids, scores, levels, skills
pnpm check        # every glyph, figure, picture and word of a look, with the one that was meant
pnpm dev          # the thing on the left under Heroes or Creatures, or /gallery.html?monsters=<part of the id>
```

## Pitfalls

- A color needs quotes in YAML: `"#2b2624"`. Without them the rest of the line is a comment.
- A word that a creature's figure does not know changes nothing, and nobody tells you. Look at it.
- What a figure can hold is a list in the engine, `WEAPONS` in `assets/base/src/gear.ts`. A game cannot add to it yet: take the closest one.
- Never write names of content into the Studio's code. If something about its look cannot be said here, add a word for everybody, with a line in the table and in `look-check.ts`.
