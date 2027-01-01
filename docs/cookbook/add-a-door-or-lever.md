# Add a door, trapdoor or lever

Use this for everything in a scene that has a state and changes the way: doors, hatches, and levers that open them.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add an entry to `objects` |
| your quest or dialogue | Only if the story opens something, or waits for it |

## Steps

1. Put it into the scene.

   ```yaml
   objects:
     - { kind: door, key: gate, name: Crooked gate, from: [5, 18], to: [7, 16] }          # any angle
     - { kind: door, key: strongroom, from: [12, 17.3], to: [12, 19.3], state: locked, dc: 20, key-item: item.brass-key }
     - { kind: trapdoor, key: hatch, at: [19, 8.25], size: [1.5, 1.5], height: 10 }        # cuts its own hole
     - { kind: lever, key: lever, at: [18, 5.4], height: 20, does: [{ set: strongroom, to: open }] }
   ```

   `state` is `closed` unless you say `open` or `locked`. Levers are `up` or `down`. Pulled back, a lever takes back what it did.

2. Leave a gap in the wall for a door. The door fills it.

3. Give a hatch a way up. Down goes by jumping, which hurts; up only goes by a link. `through` closes the ladder together with the hatch.

   ```yaml
   links:
     - { kind: ladder, from: [19, 8.25, 0], to: [20.6, 8.25, 10], through: hatch }
   ```

4. People open closed doors on their way by themselves. Locked ones need the [key](use-an-item-on-a-thing.md), which is used up by that, a skill check with Disable Device against `dc`, or a lever.

   A floor that gives way is a hatch with `unnoticed: true`. Closed, it passes for the floor: nobody can open it by hand, and a press on it walks there. A [marked area](react-to-where-the-party-walks.md) on it opens it, and whoever stands on it falls:

   ```yaml
   objects:
     - { kind: trapdoor, key: old-boards, at: [25, 12], size: [2.4, 1.8], height: 7, unnoticed: true }
   triggers:
     - { key: on-the-boards, name: On the boards, shapes: [{ at: [25, 12], size: [1.6, 1.2] }], heights: [5, 10], times: first }
   ```

   Keep the area smaller than the hatch, or it opens before anybody stands on it.

   Where there is no floor below, because the hatch leads to another scene, nobody falls: whoever stands on it steps aside.

5. A story can do it too, with the effect `set-object` (`scene/key` for a thing in [another scene](lead-to-another-scene.md)), and hears of every change as the event `object`:

   ```yaml
   do:
     - { do: set-object, with: { object: gate, to: open } }
   ```

6. In code: `act(world, { do: 'use', who, object: 'gate', how: 'close' }, deps)`. `usesOf(world, scene, 'gate')` lists what works right now.

## Check

<!-- from: apps/studio/test/watchtower.test.ts -->
```ts
  expect(t.order({ do: 'use', who: t.id, object: 'lever', how: 'pull' })).toBeNull()
  expect(t.world.objects['strongroom']).toBe('open')
```

```sh
npx vitest run packages/crpg/test/run.test.ts apps/studio/test/watchtower.test.ts   # all green
```

## Pitfalls

- A wall with the asset `door.oak` is only a wall that looks like a door. What opens is an entry in `objects`.
- A closed door stops walking, looks and arrows. Whoever is shut in behind a locked one takes no part in a fight.
- In a fight it costs a move action to use one, unless `cost` says otherwise. For things that do more than open and close: [add-something-to-use-in-a-fight.md](add-something-to-use-in-a-fight.md).
- The Studio puts them down as well: **Doors, chests and engines** in the palette.
