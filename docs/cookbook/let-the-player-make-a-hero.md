# Let the player make a hero

Use this when whoever plays shall make a hero before the game begins, or to add a class, hairstyle, color or voice they can choose from.

The character screen fills the whole window. Who the hero is stands on the left, always: portrait, name, level, basic numbers, and every chapter with what is chosen there or "Still open". On the right is the chapter somebody is at. **Nothing is chosen at first**, and every choice can be taken back. The first page tells the hero's story in the first person, with gaps to fill. **Let fate choose the rest** fills them, and leaves alone what is chosen already.

## Files

| File | What you do there |
|---|---|
| `scenes/<name>.yaml` | `chosen` at the hero whom the player makes |
| `content/hero-kinds/<name>.yaml` | The ways to begin: a class with scores, feats, skills, spells and gear. A whole new class: [add-a-class.md](add-a-class.md) |
| `assets/heroes/src/person.ts` | Clothes, hairstyles, colors of eyes. See [shape-people-from-one-body.md](shape-people-from-one-body.md) |
| `assets/heroes/src/hair.ts` | Beards, and hair for the older figures |
| `apps/studio/src/game/anybody.ts` | Colors, and what **Surprise me** does. How old such a hero can be: `HERO_AGES` in `making.ts` |
| `apps/studio/src/game/making.ts` | What is chosen and what is open, what a choice takes along, undo, figures, usual names |
| `apps/studio/src/game/chapters.ts` | The chapters: their order, and what they say on the left |
| `apps/studio/src/game/picking.ts` | Feats, skills and spells as cards with tags |
| `apps/studio/src/gui/making/` | The screen itself, a file for each kind of page |
| `game.yaml` | `settings`: the first day, mythic paths |
| `assets/heroes/files/hero-<name>-<moment>-1.mp3` | Voices to choose from. Not in the repository |

## Steps

1. Give one hero in the scene where the game begins `chosen: true`. In the Studio it is a check mark on the right: **The player makes this hero**. Everything else about them stays: where they stand, their money, their key in stories.

   ```yaml
   creatures:
     - { key: hero, hero: fighter 1, chosen: true, at: [18, 12] }
   ```

   The screen opens after **New game** and after an intro. The scene is its background, so the hero already stands where the game begins. In the Studio, **Play** begins at once with the hero of the scene, and **Make the hero** opens the screen. Whoever leaves it halfway finds everything as it was.

2. To allow only some ways to begin, list them: `chosen: [fighter, rogue]`. The hero gets the things of the class, not those of the scene. What they shall carry whatever they choose stands in `with`, and goes into their hands first: `chosen: { with: [{ item: item.club }] }`. If it is nothing to fight with, give the item `tool: true`: then the weapons of the class lie ready in the next sets, [let-heroes-change-weapon-sets.md](let-heroes-change-weapon-sets.md). You can add `kinds: [fighter, rogue]`. `peoples: [human, elf]` lets the player choose the species; without it that is the one of the hero in the scene. Where there is only one way, it is chosen already. **Another name** goes through a list of usual ones; `names: [Ada, Bram]` there makes it yours.

3. Texts name the hero with `<name>` and fit the pronouns with `<she/he/they>`. Those follow the figure: a woman is "she", a man is "he". The player does not choose them on their own. See [the story reference](../authoring/story.md).

4. A new way to begin is a file in `content/hero-kinds`; `pnpm new hero-kind "Duelist"` writes one to start from. Those of the engine are in `packages/rules-data/content/hero-kinds`, and a game leaves them out with `without: [hero-kind.*]`. The player sees none of its scores, feats or spells: they are what **Let fate choose the rest** takes, and what strangers have. Every wish list is longer than needed: the first that are allowed are taken. If they run out, anything that fits is taken, so a hero is complete with any scores.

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

   Spells are lists by level: `spells: [[], [level 1]]`. The first list is for cantrips and stays empty, because everybody has all of theirs. Spend all 20 points. The game begins only when nothing is left to choose.

   What the pages offer comes from the content: every feature of the kind `feat`, the `choices` of the class, every skill, every spell on the list of the class. A new feat in `content/feats` is there at once; `shelf` says in which group and with which tags: [sort-what-players-choose-from.md](sort-what-players-choose-from.md). In code, `makeHero(content, kind, { ..., picks })` takes what somebody has picked by hand, and `{ rest: true }` fills what is still open.

   The page **Species** shows what comes with birth, and the traits one can have instead: [add-a-people.md](add-a-people.md). The class the hero begins with is the favored one. What its first level brings, a hit point or a skill point, is chosen on the page **Skills**. Such a choice beside the points goes into `Places` as a child: it has a row of its own and never scrolls away. The page **Class** shows five levels, and all of them behind a button: [show-the-levels-of-a-class.md](show-the-levels-of-a-class.md). The page **Background** is there if the game has any: [add-a-background.md](add-a-background.md).

5. Sliders, clothes, hairstyles and kinds of faces have [a recipe of their own](shape-people-from-one-body.md). A new beard is an entry in `BEARDS`: how many locks, how long and wide, and where they flow. It grows on every face, whatever the sliders say.

   <!-- from: assets/heroes/src/hair.ts -->
   ```ts
     { id: 'short', name: 'Short beard', locks: 170, long: 0.2, wide: 0.1, lift: 0.025, flow: (at, out) => out.set(at.x * 0.2, -1, at.z * 0.3), patches: [jaw] },
   ```

6. Voices are recordings named `hero-<name>-<moment>-<n>.mp3`, with the moments `start`, `move`, `strike`, `hurt`, `won` and `down`. As soon as one is there, the page **Name, portrait** has a choice of voices. What the hero answers in conversations can have the same voices: [give-a-story-voices.md](give-a-story-voices.md).

7. The looks can be written for any hero of a scene, made by a player or not. They are a field of `hero` where it is written out:

   ```yaml
   looks: { figure: figure.person-woman, shape: 'height 172, weight 0.35', style: topknot, hair: '#a5522a', skin: '#c98f66', outfit: traveller, cloth: '#2f4f43' }
   ```

   `figure.person-man` can have a `beard` (`short`, `full`, `patriarch`, `goatee`, `moustache`, `walrus`, `chinstrap`, `chops`). `eyes` is the color of both, `otherEye` that of the right one alone; `iris` and `pupil` say what they are like, and `eyeGlow: glowing` makes them glow. `scales` (`temples`, `throat`, `stardust`, `one-side`) with a `scaleColor` gives somebody scales, and `scaleSheen: metal` makes them shine. Without `looks`, people of every ancestry get a face that depends on their name, and clothes of their class.

8. A caster has written spells down, but none in mind yet. So the game begins, and then the page **Spells** opens, where every day is prepared. A game that wants to begin without it says so in `game.yaml`; then what suits the class is prepared already.

   ```yaml
   settings:
     first-day: ready     # or: prepare, the default
     mythic: announced    # a chapter that says mythic paths will come. Default: none
   ```

## Check

```sh
npx vitest run packages/rules-data/test/kinds.test.ts assets/heroes apps/studio/test/making.test.ts
pnpm dev       # open "The festival green", press "Make the hero"
```

All of it works with a controller. LB and RB turn the chapters, LT and RT the leaves of one, A picks and puts back, B goes to the list on the left, then to the story, and asks before it leads out, Y goes on to what is open next, and at the end it is **Let’s go**. Select takes the last step back. X is the most useful thing of a page: the tags, all levels, another six strangers. Start stays free: in a finished game it opens the menu. The right stick turns the hero, or scrolls what there is to read. Where there is only one thing to choose, the light goes to the next open chapter on the left as soon as it is chosen: `leap()` from `useLists()` does it. The last thing in the list is always **Let’s go**: it counts what is open, and lights up when nothing is. On **Looks** the left stick leads back to the list, and only the cross changes values. Whoever writes a name with a controller finds the space on the board and deletes with X. After a change: `pnpm hands "Make a hero"`.

## Pitfalls

- The body, clothes and hair are files that are not in the repository. Without them a figure built by code stands there, and sliders don't show.
- `figure.man` and `figure.woman` are the figures from before there were sliders. Saves with them still load, and the screen turns them into the new ones.
- The player makes one hero. The check of the scene tells you if there are two.
- Give the scene a hero of the level at which the game begins: the screen makes heroes of level 1.
- A game with `base: nothing` needs at least one `hero-kind`, or **New game** has nothing to offer.
