# Add a leaning, or let a deed move one

Use this when decisions and deeds should pull heroes to one of two sides. Good and evil, law and chaos are two of them, and every game has them: they make the alignment. A game adds as many of its own as it likes, such as sun and moon, or a tie to fire or water. Rules, stories, portraits and the interface can read where heroes stand, and one leaning can push another.

What somebody feels about somebody else is no leaning: [keep-a-value-between-two.md](keep-a-value-between-two.md).

## Files

| File | What you do there |
|---|---|
| `content/leanings/<name>.yaml` in your game | Your own leaning. What belongs to the world of one game stays in that game |
| `game.yaml` of your game | `without: [leaning.law-and-chaos]`, if you do not want one of the engine |
| `stories/<name>/*.yaml` | Decisions that move it, and conditions that ask for it |
| `packages/rules-data/content/leanings` | The two that every game has. Nothing of a single game goes here |
| nothing in `packages/rules/src` | |

## Steps

1. A leaning is one number per creature. `pnpm new leaning "Your word"` makes the file.

   ```yaml
   id: leaning.your-word
   name: Your word
   text: Whether you keep what you promise.
   min: -100
   max: 100
   start: 0
   shown: true                               # false: players never see it. A list says where: [after-answer], [sheet]
   low: { name: broken, color: "#b07cff" }   # what lies at min; the color is the light on the portrait
   high: { name: kept, color: "#8fd0ff" }
   steps:
     - { id: bound-by-word, name: Bound by their word, from: 60, until: 40 }
   ```

   A step is reached at `from` and kept until the value is back beyond `until`, so nobody flickers at the edge. `from` above `until` leads to `max`, below it to `min`.

2. What a step can have:

   | Field | |
   |---|---|
   | `features:` | What everybody on it has, for as long as they stand there |
   | `grows: halo` or `horns` | Shows on photos and drawn faces, and the eyes glow |
   | `look: sun` | The painted look that is shown on this step, if there is a picture of it |
   | `paint: "Now touched by …"` | What a painter is told to change for that look. With it, the look can be ordered in the portrait studio |

3. Move it in a story, below 0 towards `low`, above towards `high`. Without `character` it is whoever talks, otherwise the main character. `party: true` is everybody.

   ```yaml
   effects: [{ do: lean, with: { good-and-evil: -10 } }]
   ```

4. Ask for it in a story. The number has the name of the leaning, `leaning` holds the steps of all of them, and `party-good-and-evil` is the average.

   ```yaml
   when: { any: [{ fact: good-and-evil, of: speaker, at-least: 20 }, { fact: alignment, of: speaker, is: LG }] }
   ```

5. Use it in the rules. A step counts like a type of creature, and the number is a value:

   ```yaml
   id: feature.merciless-blade
   name: Merciless Blade
   text: +1 on damage for every 25 points towards evil, and +2 on attacks against the good.
   kind: item-property
   modifiers:
     - { stat: damage.weapon, value: "max(0, floor(leaning.good-and-evil / -25))", when: { using: this-item } }
     - { stat: attack, value: 2, when: { using: this-item, target-is: good } }
   ```

6. Let deeds move it, and let it push others. `on:` of a leaning hears every moment for everybody, and `as` says whom it moves. `spell.cast` carries the id, the school and the descriptors of the spell as tags. This one has a price at both ends:

   <!-- from: packages/rules-data/test/cookbook/add-a-leaning.test.ts -->
   ```ts
   on: {
     // Blessings and curses have their price.
     'spell.cast': [
       { handler: 'lean', when: { tag: ['action.bless', 'action.prayer'] }, params: { leaning: TIDE, by: 2 } },
       { handler: 'lean', when: { tag: 'action.bane' }, params: { leaning: TIDE, by: -2 } },
     ],
     'creature.died': { handler: 'lean', as: 'by', when: { 'target-is': 'good' }, params: { leaning: TIDE, by: -15 } },
     // Beyond 40 on either side, every further step costs as much of the good in somebody.
     'leaning.changed': { handler: 'push-leaning', params: { of: TIDE, leaning: GOOD, beyond: 40, by: -1 } },
     // And every night there takes more, the closer to the end the more.
     rest: { handler: 'lean', when: { is: ['sunlit', 'moonstruck'] }, params: { leaning: GOOD, by: `-ceil(max(${TIDE}, -${TIDE}) / 10)` } },
   },
   ```

   `push-leaning` works while somebody moves away from the start. The way back gives nothing back. For everything else there is `lean` at any moment, with a value that may name other leanings.

7. In code: `ctx.lean(who, 'leaning.good-and-evil', -10)` in any handler. The moments:

   | Moment | |
   |---|---|
   | `leaning.changing` | Change `by`; 0 stops it. The handler `scale-leaning` needs no code |
   | `leaning.changed` | `entered` and `left` are the steps |
   | `leaning.ended` | Somebody has just arrived at `min` or `max`. `end` is `low` or `high`, `main` says whether it is the main hero. Nothing happens by itself: what it means to be lost is up to the game |

   <!-- from: packages/rules-data/test/cookbook/add-a-leaning.test.ts -->
   ```ts
   { data: { id: 'feature.deaf-to-the-moon', name: 'Deaf to the Moon', text: 'The moon pulls only half as hard.', kind: 'feat', on: { 'leaning.changing': { handler: 'scale-leaning', params: { leaning: TIDE, towards: 'low', times: 0.5 } } } } },
   ```

8. A hero can begin somewhere else: `leanings: { leaning.your-word: 30 }` in a scene, or the slider under **Build** in the Studio.

**The alignment.** Good and evil, law and chaos are ordinary leanings with one more field:

```yaml
alignment:
  - { letter: G, from: 35, until: 25, at: 60 }
  - { letter: E, from: -35, until: -25, at: -60 }
```

- The letters follow the number. In between, somebody is neutral.
- `at` is where somebody begins who has the letter already: heroes, monsters, and those in older saves. Nothing has to be written twice.
- Whoever makes a hero chooses both on the page **Calling**.
- Only one leaning decides about each pair of letters. A third one of your game pushes them instead (step 6).
- For other numbers: `change: leaning.good-and-evil` in the content of your game, with only what is different: [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

## Check

```sh
pnpm validate                        # "… definitions, all fine."
pnpm story check <story>             # proven, with the new decisions
npx vitest run packages/rules-data   # all green
```

In the Studio: move the slider of a hero past a step. The face glows, grows what the step says, and the painted portrait changes if it has that look. In the book of the hero the bar shows the value.

## Pitfalls

- Give a decision that moves a leaning `once: ever`, or somebody will click their way to the end. It also keeps `pnpm story check` fast.
- `from` and `until` must differ. The validator says so.
- Ask for steps in the rules, not for the bare number, if something should not switch on and off at an edge.
- A listener on `leaning.changing` must not ask the player anything. In a story there is nobody to answer.
- Two leanings that push each other for ever end in an error. Let one of them only push from `beyond`.
- `seam: true` belongs to one leaning of a game: the seam of an interface with two sides moves with it.
- The id of a leaning, those of its steps and their `look` are written into saves. Do not rename them later.
