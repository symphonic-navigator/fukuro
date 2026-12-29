# Let the player make a hero

Use this when whoever plays shall choose name, class, looks and ability scores of a hero before the game begins, or to add a class, hairstyle, color or voice they can choose from.

## Files

| File | What you do there |
|---|---|
| `scenes/<name>.yaml` | `chosen` at the hero whom the player makes |
| `content/hero-kinds/<name>.yaml` | The ways to begin: a class with scores, feats, skills, spells and gear |
| `assets/heroes/src/person.ts` | Clothes, hairstyles, colors of eyes. See [shape-people-from-one-body.md](shape-people-from-one-body.md) |
| `assets/heroes/src/hair.ts` | Beards, and hair for the older figures |
| `apps/studio/src/game/anybody.ts` | Colors, and what **Surprise me** does |
| `apps/studio/src/game/making.ts` | Figures, usual names, points for the scores |
| `assets/heroes/files/hero-<name>-<moment>-1.mp3` | Voices to choose from. Not in the repository |

## Steps

1. Give one hero in the scene where the game begins `chosen: true`. In the Studio it is a check mark on the right: **The player makes this hero**. Everything else about them stays: where they stand, their money, their key in stories.

   ```yaml
   creatures:
     - { key: hero, hero: fighter 1, chosen: true, at: [18, 12] }
   ```

   The editor opens after **New game** and after an intro. The scene is its background, so the hero already stands where the game begins. Name, class and looks of the scene are what it begins with. In the Studio, **Play** begins at once with the hero of the scene, and **Make the hero** opens the editor.

2. To allow only some ways to begin, list them: `chosen: [fighter, rogue]`. The hero gets the things of the class, not those of the scene. What they shall carry whatever they choose stands in `with`, and goes into their hands first: `chosen: { with: [{ item: item.club }] }`. If it is nothing to fight with, give the item `tool: true`: then the weapons of the class lie ready in the next sets, [let-heroes-change-weapon-sets.md](let-heroes-change-weapon-sets.md). You can add `kinds: [fighter, rogue]`. `peoples: [human, elf]` lets the player choose where the hero comes from; without it that is the people of the hero in the scene. **Another name** goes through a list of usual ones; `names: [Ada, Bram]` there makes it yours.

3. Texts name the hero with `<name>` and fit the pronouns with `<she/he/they>`. Those follow the figure: a woman is "she", a man is "he". The player does not choose them on their own. See [the story reference](../authoring/story.md).

4. A new way to begin is a file in `content/hero-kinds`; `pnpm new hero-kind "Duelist"` writes one to start from. Those of the engine are in `packages/rules-data/content/hero-kinds`, and a game leaves them out with `without: [hero-kind.*]`. Every wish list is longer than needed: the first that are allowed are taken. If they run out, anything that fits is taken, so a hero is complete with any scores. The player sees this as a suggestion on the pages **Feats**, **Skills** and **Spells** and can change all of it.

   ```yaml
   id: hero-kind.duelist
   name: Duelist
   text: Quick, and gone before the other one has drawn.
   can: ["A light blade and no armor to speak of"]
   order: 5                                         # lower ones come first
   class: class.fighter
   scores: { str: 12, dex: 16, con: 14, int: 13, wis: 10, cha: 10 }
   freeScore: dex
   feats: [feature.weapon-finesse, feature.dodge, feature.improved-initiative, feature.toughness]
   choices: { bonus-feat: ["feature.weapon-focus:item.short-sword", feature.iron-will] }
   skills: [climb, swim, intimidate, survival]
   equipment: [{ item: item.short-sword }, { item: item.studded-leather }]
   look: { outfit: traveller, cloth: "#2f4390" }    # what they wear to begin with
   ```

   Spells are lists by level: `spells: [[cantrips], [level 1]]`. Points that are left over are shown, so spend 20. The game begins only when nothing is left to choose.

   What the pages offer comes from the content: every feature of the kind `feat`, the `choices` of the class, every skill, every spell on the list of the class. A new feat in `content/feats` is there at once. In code, `makeHero(content, kind, { ..., picks })` takes what somebody has picked by hand, and `{ rest: true }` fills what is still open.

   The page **People** shows what the people of the hero brings, and the traits one can have instead: [add-a-people.md](add-a-people.md). The class the hero begins with is the favored one. What its first level brings, a hit point or a skill point, is chosen on the page **Calling**.

5. Sliders, clothes, hairstyles and kinds of faces have [a recipe of their own](shape-people-from-one-body.md). A new beard is an entry in `BEARDS`: how many locks, how long and wide, and where they flow. It grows on every face, whatever the sliders say.

   <!-- from: assets/heroes/src/hair.ts -->
   ```ts
     { id: 'short', name: 'Short beard', locks: 170, long: 0.2, wide: 0.1, lift: 0.025, flow: (at, out) => out.set(at.x * 0.2, -1, at.z * 0.3), line: beardline },
   ```

6. Voices are recordings named `hero-<name>-<moment>-<n>.mp3`, with the moments `start`, `move`, `strike`, `hurt`, `won` and `down`. As soon as one is there, the editor has a choice of voices.

7. The looks can be written for any hero of a scene, made by a player or not. They are a field of `hero` where it is written out:

   ```yaml
   looks: { figure: figure.person-woman, shape: 'height 172, weight 0.35', style: topknot, hair: '#a5522a', skin: '#c98f66', outfit: traveller, cloth: '#2f4f43' }
   ```

   `figure.person-man` can have a `beard` (`short`, `full`). `eyes` is the color of both, `otherEye` that of the right one alone; `iris` and `pupil` say what they are like. Without `looks`, people of every ancestry get a face that depends on their name, and clothes of their class.

## Check

```sh
npx vitest run packages/rules-data/test/kinds.test.ts assets/heroes apps/studio/test/making.test.ts
pnpm dev       # open "The festival green", press "Make the hero"
```

All of it works with a controller: LB and RB turn the pages, A picks and puts back, left and right change a value, the right stick turns the hero and comes closer.

## Pitfalls

- The body, clothes and hair are files that are not in the repository. Without them a figure built by code stands there, and sliders don't show.
- `figure.man` and `figure.woman` are the figures from before there were sliders. Saves with them still load, and the editor turns them into the new ones.
- The player makes one hero. The check of the scene tells you if there are two.
- Give the scene a hero of the level at which the game begins: the editor makes heroes of level 1.
- A game with `base: nothing` needs at least one `hero-kind`, or **New game** has nothing to offer.
