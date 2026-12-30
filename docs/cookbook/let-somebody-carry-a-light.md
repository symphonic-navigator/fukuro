# Let somebody carry a light

Use this for a torch, a spell, a blessing or a creature that shines: light that goes along with a figure. It is one thing for the rules and for the picture. Nobody has to keep the two together.

## Files

| File | What you do there |
|---|---|
| `content/**/<name>.yaml` | A feature with the rule `sheds-light`, and the color of the light in its `look` |
| `stories/<name>/*.yaml` | Only if a story gives it: the effect `bestow` |
| `code/assets/<land>/…` | Only for a landscape that paints itself: `CarriedGlow` |

## Steps

1. Write the feature. `set` is how far it is bright, in feet. For as far again it is one step brighter than without it.

   <!-- from: packages/rules-data/content/spell-effects/light.yaml -->
   ```yaml
   rules: [{ rule: sheds-light, set: 20 }]
   look: { light: "#fff1cf" }
   ```

   Without a color it is that of a small flame.
2. Give it to somebody. The spell Light of the rulebook does it with `apply`, as all spells do. An item of armor or a ring has it among its properties, a creature among its features. A story does it with `bestow`:

   ```yaml
   effects:
     - { do: bestow, with: { feature: feature.light, hours: 24, character: character.ann } }
   ```

   `bestow` works for every feature: a blessing, a curse, an oath. `hours` and `minutes` count together, `until-rest: true` ends it with the next night, and without any of them it stays for good. Without `character` it is whoever talks.
3. Ask for it where it matters. The condition is a fact about somebody:

   ```yaml
   when: { fact: feature, of: anyone, includes: light }
   ```
4. Let your own landscape shine. Figures, and everything with an ordinary material of three.js, get the light by themselves. A landscape that adds up its light in its own shader takes it from `CarriedGlow`:

   ```ts
   import { CarriedGlow } from '@fukuro/game/land'
   const carried = new CarriedGlow()
   // Where the light of a material is added up: the place, counted from the corner of the land, and which way the surface looks.
   light = light.add(carried.on(here, normal))
   // In update(), with the people it hears of, and how high the ground is under them.
   carried.follow(people, height)
   ```

   The Dry Cellar does it: `assets/base/src/tavern/surfaces.ts`.

## Check

```sh
npx vitest run packages/crpg/test/light.test.ts packages/render/test/carried.test.ts
pnpm map scenes/<scene>.yaml --overlay light   # how bright it is without anybody
```

In the Studio play a dark scene, open **Skills** and cast Light on somebody.

## Pitfalls

- It gives the bearer away. Whoever sneaks with a light is seen as in bright day.
- In a scene that is bright everywhere it changes nothing in the rules, and hardly anything in the picture.
- Two of them shine at the same time in the picture, one with the quality Low: those near the middle of it. The rules count all of them.
- In a fight the squares are lit anew before each turn, not while somebody is on their way.
- `only-the-newest` lets a caster keep one light at a time, as the rulebook wants. Leave it out for a light that is no spell.
- The first light of a game makes the materials of the picture anew, which takes a moment. Let it begin where nobody runs: in a conversation, with a spell.
