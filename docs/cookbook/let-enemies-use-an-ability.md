# Let enemies use an ability well

Use this when you add a spell or an action, and want enemies and friends to use it when it is worth it.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/<spells or actions>/<name>.yaml` | `worth`, only if its data does not say what it does |
| `packages/rules-data/content/traits/<name>.yaml` | `favourites`, `cast`, `heal`, `boost`, `hinder`: how much somebody likes it |

## Steps

1. Usually there is nothing to do. A mind reads `damage`, `heal`, `save`, `apply`, `target` and the features that are handed out, and works out what it brings here and now: how many it hits, how likely it is, how long it lasts, whether a friend stands in the fire.

2. Run `pnpm validate`. If the ability is listed under "No mind can tell what these are good for", a handler does something nobody can read from the data. Say it with `worth`: hit points gained or saved by one use, as a number or a formula.

   <!-- from: packages/rules-data/content/spells/spiritual-weapon.yaml -->
   ```yaml
   worth: "4 * min(3, caster.level)"
   ```

   A usual round of a creature of level 1 is worth 4, of level 5 it is 12. `worth: 0` means that nobody without a player ever uses it.

3. If one creature should like it more than others, name it in the `favourites` of its values, in the stat block or in the scene:

   <!-- from: scenes/four-camps.yaml -->
   ```yaml
     - { key: reader, name: The Grey Reader, hero: wizard 5, side: monsters, at: [74, 12], kind: kind.undead, traits: [trait.caster, trait.cunning], values: { favourites: [action.fireball] } }
   ```

4. Watch it: `pnpm sim --heroes wizard:3 --monsters "goblin*4" --why`.

5. If somebody should use it at a certain moment, whatever it is worth, a plan of the scene can order it: `orders: [{ who: chief, script: use, with: { action: action.wake, from: 2 } }]`. See [add-a-fight-script.md](add-a-fight-script.md).

## Check

- `pnpm validate` no longer lists it.
- `pnpm sim` with `--why` shows it among what was weighed, with reasons such as `damage`, `could-fall` or `did-not-work`.

## Pitfalls

- Minds don't cheat. They don't know the hit points, saves or spells of an enemy, only what they have seen. A spell that "should" have been used may have looked bad to them. `--why` tells.
- What has failed is remembered: after one fire that did nothing, a creature with `learning` of 0.8 or more takes something else, and calls it out if it `talks`.
- `worth` comes on top of what the data says. Don't put it on a spell that does plain damage.
