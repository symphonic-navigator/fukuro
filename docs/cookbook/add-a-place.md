# Add a place that is good for something

Use this for a spot where somebody hides, shoots, holds a doorway, works or gets away. Whoever it suits uses it because it is worth it. Nobody has to, unless it is their post.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add an entry to `places` |
| `packages/rules-data/content/meanings/<name>.yaml` | Only for a meaning that is not there yet. In a game: `content/meanings` |

## Steps

1. Say where it is and what it is good for. There are `hide`, `shoot`, `hold`, `escape`, `work` and `sleep`.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
     - { key: crates, name: Behind the crates, means: [hide, shoot], at: [11.5, 19.5], size: [3, 1], room-for: 2 }
   ```

   | Field | Meaning |
   |---|---|
   | `at`, `size`, `turn`, `height` | Its middle and size in squares, degrees, feet. On an upper floor it needs the `height` of that floor |
   | `room-for` | How many it holds. 1 without a word |
   | `who` | Keys of creatures or groups who may use it. Without it everybody |
   | `object` | It belongs to this thing and is worth nothing once that is broken |
   | `post`, `reach` | Who belongs here, and how many feet they go from it. 10 without a word |
   | `shown` | `open`, `found` (with `secret`), or `never`: what players see |

2. Tie somebody to it with `post`. They stay within `reach` feet and come back to it, whatever happens, and they never flee.

   <!-- from: scenes/broken-fort.yaml -->
   ```yaml
     - { key: engine, name: Beside the catapult, means: [work], at: [31.5, 21.5], size: [5, 5], room-for: 2, post: [crew-1, crew-2], object: catapult, reach: 5 }
   ```

3. For a meaning of your own, say what it is worth to whom. The keys are roles: `any`, `hurt`, `strike`, `shoot`, `cast`, `flee`. 1 is as much as a good round.

   ```yaml
   id: meaning.shrine
   name: Shrine
   text: Whoever is hurt feels safer here.
   worth: { hurt: 0.4 }
   sign: "✚"
   ```

4. Whether players see places at all is up to the scene, `show-places: clear`, `faint` or `off`, or to the settings of the story.

## Check

```sh
pnpm map <scene> --overlay places     # where they are, and whose
pnpm game . check                     # nobody gets there, no room, a post out of reach
npx vitest run packages/mind/test/places.test.ts packages/crpg/test/inspect.test.ts
```

## Pitfalls

- A place is worth a little, not a command. If somebody ignores it, `pnpm sim --scene <scene> --why` shows what was worth more.
- Not everything needs a place. Minds see cover and doorways by themselves; a place tells them what cannot be seen, such as a way out.
- `at` is the middle. A place of 2 by 1 squares has its middle on a line between squares.
