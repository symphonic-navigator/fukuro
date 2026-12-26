# Add a leaning, or let a deed move one

Use this when decisions and deeds should pull heroes to one of two sides, such as heaven and hell. Rules, stories and portraits can read where they stand.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/leanings/heaven-and-hell.yaml` | The one that every game has: its steps, and what it means for good and evil |
| the content pack of your game | Another leaning, or the same one with other lines |
| `stories/<name>/*.yaml` | Decisions that move it, and conditions that ask for it |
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
   shown: true                               # false: players never see it
   low: { name: broken, color: "#b07cff" }   # what lies at min; the color is the light on the portrait
   high: { name: kept, color: "#8fd0ff" }
   steps:
     - { id: bound-by-word, name: Bound by their word, from: 60, until: 40 }
   alignment:
     - { letter: L, from: 50, until: -20 }
     - { letter: C, from: -50, until: 20 }
   ```

   A step is reached at `from` and kept until the value is back beyond `until`, so nobody flickers at the edge. `from` above `until` leads to `max`, below it to `min`. A step may have `look:`, the look of the portrait ([add-a-portrait-look.md](add-a-portrait-look.md)), and `features:`, which everybody on it has.

   `alignment` is the map to the letters G, E, L and C. In between, somebody is neutral. Leave it out if heaven is not the same as good.

2. Move it in a story, below 0 towards `low`, above towards `high`. Without `character` it is whoever talks, otherwise the main character. `party: true` is everybody.

   ```yaml
   effects: [{ do: lean, with: { heaven-and-hell: -10 } }]
   ```

3. Ask for it in a story. The number has the name of the leaning, `leaning` holds the steps, and `party-heaven-and-hell` is the average.

   ```yaml
   when: { any: [{ fact: heaven-and-hell, of: speaker, at-least: 20 }, { fact: leaning, of: speaker, includes: touched-by-heaven }] }
   ```

4. Use it in the rules. A step counts like a type of creature, and the number is a value:

   ```yaml
   id: feature.hellfire-blade
   name: Hellfire Blade
   text: +1 on damage for every 25 points towards hell, and +2 on attacks against those touched by heaven.
   kind: item-property
   modifiers:
     - { stat: damage.weapon, value: "max(0, floor(leaning.heaven-and-hell / -25))", when: { using: this-item } }
     - { stat: attack, value: 2, when: { using: this-item, target-is: touched-by-heaven } }
   ```

5. Let deeds move it. `on:` of a leaning hears every moment for everybody, and `as` says whom it moves. The handler `lean` does the moving. To change a leaning that is there already, leave it out and define it again:

   <!-- from: packages/rules-data/test/cookbook/add-a-leaning.test.ts -->
   ```ts
   const heavenAndHell = {
     id: HEAVEN, name: 'Heaven and hell', low: { name: 'hell', color: '#ff5a2c' }, high: { name: 'heaven', color: '#ffd76a' },
     steps: [{ id: 'touched-by-heaven', name: 'Touched by heaven', look: 'heaven', from: 40, until: 25 }, { id: 'marked-by-hell', name: 'Marked by hell', look: 'hell', from: -40, until: -25 }],
     // No "alignment": in this game heaven is not the same as good.
     on: { 'creature.died': { handler: 'lean', as: 'by', when: { 'target-is': 'good' }, params: { leaning: HEAVEN, by: -15 } } },
   }
   ```
   <!-- from: packages/rules-data/test/cookbook/add-a-leaning.test.ts -->
   ```ts
   without: [HEAVEN],
   ```

6. In code: `ctx.lean(who, 'leaning.heaven-and-hell', -10)` in any handler. Hook points are the moments `leaning.changing` (change `by`, 0 stops it) and `leaning.changed` (`entered` and `left` are the steps). A feature that halves every pull towards hell needs no code:

   <!-- from: packages/rules-data/test/cookbook/add-a-leaning.test.ts -->
   ```ts
   { data: { id: 'feature.deaf-to-hell', name: 'Deaf to Hell', text: 'Hell pulls only half as hard.', kind: 'feat', on: { 'leaning.changing': { handler: 'scale-leaning', params: { leaning: HEAVEN, towards: 'low', times: 0.5 } } } } },
   ```

7. A hero can begin somewhere else: `leanings: { leaning.heaven-and-hell: 30 }` in a scene, or the slider under **Build** in the Studio. Far enough out it changes the letters of the alignment, too.

## Check

```sh
pnpm validate                        # "… definitions, all fine."
pnpm story check <story>             # proven, with the new decisions
npx vitest run packages/rules-data   # all green
```

In the Studio: move the slider of a hero past a step. The face glows, and the painted portrait changes if it has that look. In the book of the hero the bar shows the value.

## Pitfalls

- Give a decision that moves a leaning `once: ever`, or somebody will click their way to heaven. It also keeps `pnpm story check` fast.
- `from` and `until` must differ. The validator says so.
- Ask for steps in the rules, not for the bare number, if something should not switch on and off at an edge.
- A listener on `leaning.changing` must not ask the player anything. In a story there is nobody to answer.
- The id of a leaning and those of its steps are written into saves. Do not rename them later.
