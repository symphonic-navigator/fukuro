# Make nights cost food

Use this when resting shall not be free: everybody who comes along eats a ration, and whoever gets none sleeps without getting anything back. Without it nobody has to eat.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `rations`: the item that is eaten |
| `content/items/<name>.yaml` | An item of your own, if the trail ration of the engine does not suit |
| `stories/<name>/shop.yaml` | A merchant who sells it |

## Steps

1. Name the item. The engine brings `item.trail-ration`; any other item works the same way.

   ```yaml
   # game.yaml
   settings:
     rations: item.trail-ration   # none: nobody has to eat
   ```

2. Give the party some to begin with. For whoever is there from the start, put it into the equipment in the scene. It lies in the bag at once, because it is worn nowhere.

   ```yaml
   - key: hero
     hero: { name: Rowan, equipment: [{ item: item.trail-ration }] }
     chosen: { with: [{ item: item.trail-ration }] }   # if the player makes this hero
   ```

   Whoever joins later brings theirs with an effect beside `join`:

   ```yaml
   effects: [{ do: join, with: { character: character.brana } }, { give: item.trail-ration }]
   ```

3. Let somebody sell it. Without `count` there is no end to it, and the price is what limits the nights. `price` is optional: a trail ration is worth half a gold piece, as in the rulebook.

   ```yaml
   stock:
     - { id: ration, item: item.trail-ration, price: 10 }
   ```

4. Know what the engine does with it:

   - One ration for everybody who comes along, temporary companions too. Those who wait at home, the dead and animals need none.
   - Only what lies in the bag counts, not what is stored at home.
   - Are there too few, those eat first to whom the night gives something. On the page Camp the player presses on a name to say otherwise, also to save a ration for later.
   - A camp with `supplies` feeds everybody, and the bag stays shut: [choose-how-a-game-rests.md](choose-how-a-game-rests.md).
   - Whoever goes without gets back no hit points, spells or daily uses, and their conditions stay. The eight hours pass for them too, so spells run out.
   - `{ do: rest }` in a story is a gift: it costs nothing and heals everybody.

## Check

- `pnpm validate` says if the item is not there.
- `npx vitest run packages/crpg/test/camp.test.ts apps/studio/test/company.test.ts` passes.
- `pnpm dev`, press Play, then N: the page Camp says how many are left and who eats.

## Pitfalls

- Can the party run out of money and food at the same time? Then it can never heal by sleeping again. Leave some food where they can find it, or a story that lets them sleep for free.
- Heroes in saves from before have no rations. Give them some with a step in `saves.ts`: [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).
- A game that has replaced the page Camp has to show `rations` itself, and call `feed`: [replace-a-page.md](replace-a-page.md).
