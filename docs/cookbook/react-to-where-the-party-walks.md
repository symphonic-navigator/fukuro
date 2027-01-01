# Call something when the party comes to a place

Use this when something shall happen because the party walks through a part of a scene: a remark, a quest that goes on, a gate that shuts, a script. For something the player clicks on, use a spot: [play-a-story-in-the-studio.md](play-a-story-in-the-studio.md).

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | The marked area, in `triggers` |
| `stories/<name>/*.yaml` | A reaction that listens to it, or a bark that it says |
| `stories/<name>/hooks.ts` | Only if YAML cannot decide it: the script |

## Steps

1. Draw the area in the Studio: **Trigger** in the palette, or **Triggers** in the panel of the scene. It can be drawn as rectangles, square by square, or as an outline with a click per corner. In the file:

   <!-- from: scenes/fire-at-the-ford.yaml -->
   ```yaml
   triggers:
     - { key: halfway, name: Halfway to the wolves, outline: [[13, 0], [16, 0], [15, 18], [12, 18]], times: first, says: bark.wolves-ahead }
     - { key: fireside, name: By the fire, squares: ['6,8', '7,8', '6,9', '7,9', '8,9', '7,10'] }
   ```

   | Field | What it is |
   |---|---|
   | `key` | What the story calls it |
   | `shapes` | Rectangles and discs: `{ at: [18, 5], size: [5, 5], round: true }`. `at` is the middle, `turn` in degrees |
   | `squares` | Single squares, as `'x,y'` |
   | `outline` | The corners of a polygon, `[x, y]`, one after the other |
   | `heights` | `[8, 20]`: only on floors between these heights, in feet |
   | `times` | `every` time the party comes in (normally), or only the `first` time |
   | `says` | A bark, without any reaction: [let-somebody-make-a-remark.md](let-somebody-make-a-remark.md) |

   One area may use all three kinds of shapes at once.

2. For everything else let a reaction wait for the event `passed`. All conditions and effects of stories work there.

   <!-- from: stories/ford/barks.yaml -->
   ```yaml
   ---
   id: reaction.back-at-the-fire
   summary: Whoever comes back to the fire after a night has something to say about it.
   when: { all: [{ happened: passed, with: { trigger: fireside } }, { state: state.nights, at-least: 1 }] }
   again: true
   effects: [{ say: bark.back-at-the-fire }]
   ```

   `again: true` fires each time the party comes in. Without it the reaction fires once and stays fired.

   `sneaking: true` beside the trigger asks for a party that comes on tiptoe: whoever comes in first, and all who go with them. Somebody they have left behind does not count. So two reactions make two ways into a room:

   ```yaml
   when: { happened: passed, with: { trigger: kitchen, sneaking: true } }     # the cook has not heard them
   when: { happened: passed, with: { trigger: kitchen, sneaking: false } }    # the cook turns around
   ```

3. If conditions are not enough, give the reaction a script. It runs after the effects, sees the event, and answers with effects:

   <!-- from: packages/story/test/bark.test.ts -->
   ```ts
   const hook = defineStoryHook({
     name: 'found-something', doc: 'Says something about what was found.', at: 'reaction', params: z.strictObject({ about: z.string() }),
     run: (ctx) => { if (ctx.event?.['what'] === ctx.params.about) ctx.effect({ say: 'bark.pond' }) },
   }) as AnyHook
   ```

   <!-- from: packages/story/test/bark.test.ts -->
   ```yaml
   hooks: [{ hook: found-something, params: { about: horn } }]
   ```

   In a game it stands in the list `hooks` of `hooks.ts`. After `passed`, `ctx.event` holds `trigger`, `who` and `sneaking`. The rest is in [add-a-story-hook.md](add-a-story-hook.md).

## Check

```sh
pnpm story stamp stories/<name>
pnpm story check stories/<name>
npx vitest run packages/crpg/test/triggers.test.ts apps/studio/test/barks.test.ts   # in a game: pnpm check
pnpm dev       # open the scene, press Play, and walk through it
```

A playthrough reports it like this: `{ report: passed, with: { trigger: fireside } }`. If a condition asks for `sneaking`, say there what it is: `{ trigger: kitchen, sneaking: false }`.

## Pitfalls

- `happened: passed` stays true for good once the party has been there. A reaction that also waits for something else fires as soon as that comes, wherever the party is then. If the party has to come in after it, let the something else set a state, ask for the state, and give the reaction `again: true`: then only coming in fires it.
- The party counts as one. The area calls when the first of them comes in, and again only after all of them have been outside.
- Nothing is called during a fight. Whoever stands inside when it ends comes in then.
- `times: first` belongs to the scene, and to every save. It is used up even if the reaction decided to do nothing. If a condition has to be met first, use `every`, and `once: true` on the reaction.
- A key that a story waits for must not change. The validator does not know the scenes, so a misspelled `trigger` in a condition stays silent.
- Leave room at the edges. An area of a single square is easily walked past.
