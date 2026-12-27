# Add a patrol

Use this for guards who walk a round while nothing else happens.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add an entry to `patrols` |

## Steps

1. Name who walks, and the points of the round. The first one leads, the others follow.

   <!-- from: scenes/night-at-the-well.yaml -->
   ```yaml
     - key: night-watch
       who: [ulf, sten]
       points:
         - { at: [14, 11], wait: 8, do: look-around }
         - { at: [24, 11.5], wait: 12, do: look-around }
         - { at: [30, 11], wait: 6 }
   ```

   | Field | Meaning |
   |---|---|
   | `at`, `height` | Squares, and feet above the ground for an upper floor. The way between two points is found by itself |
   | `wait` | Seconds |
   | `do` | `stand` keeps looking ahead, `look-around` turns about |
   | `route` | `there-and-back`, or `circle` |
   | `pace` | Feet per round, usually 30 |

2. Nothing more. Doors on the way are opened. After a fight, or after looking for a noise, they go on with their round. Where they are depends only on the time that has passed, so after an hour away they stand where they would have walked to.

3. In the Studio: select a creature, **Send on a round**, and click the points on the map.

## Check

```sh
npx vitest run apps/studio/test/story.test.ts   # says which patrol has no way, and between which points
```

## Pitfalls

- A locked door on the round is a mistake. The check names it.
- A patrol that never looks around has a back, and a rogue behind it is not seen.
- One creature walks one round only.
