# Hide something

Use this for secret doors, traps, treasures and clues: anything the heroes must notice in passing or search for.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add an entry to `secrets`. Or use the Studio: Things and trees, Hidden thing |
| your quest or dialogue code | Only if a story hides or shows something by itself |

## Steps

1. Put it into the scene.

   ```yaml
   secrets:
     - key: tunnel                # unique in the scene
       name: Smugglers' tunnel
       text: A narrow passage. It smells of the sea and of fraud.
       at: [17, 10]               # the square; a wall is fine
       dc: 20                     # up close; every 10 feet add 1
       range: 30                  # feet from which it can be noticed in passing; 0: only by searching
       skill: perception          # any skill of the game
       passive: hidden            # optional: nobody sees the rolls made in passing; without it the skill decides
   ```

   Usual DCs: 0 for something in plain view, 15 for a concealed door, 20 for a secret door.

2. That is all. Each hero rolls when the thing comes into range and sight, and again each time they get 10 feet nearer. The log shows a failed roll too, but never what was missed. Searching is a move action, reaches 10 feet and can be repeated.

3. A story can also do it by itself, without a roll:

   <!-- from: packages/rules-data/test/cookbook/ask-for-a-skill-check.test.ts -->
   ```ts
   let state = change(t.state, content, (w) => hide(w, {
     id: 'cellar-door', name: 'Cellar door', text: 'Under the carpet, of course.', at: { x: 4, y: 7, layer: 0 },
     side: 'heroes', skill: 'perception', dc: 20, range: 30,
   })).state
   ```

   <!-- from: packages/rules-data/test/cookbook/ask-for-a-skill-check.test.ts -->
   ```ts
   // Somebody has talked: no roll needed.
   state = change(state, content, (w) => reveal(w, 'cellar-door', speaker)).state
   ```

4. React to it: the event `found` (`who`, `secret`, `name`, `at`, `check`), or `state.secrets['cellar-door'].found`, which holds the finder or null. Features listen at the moment `secret.found`.

5. To make someone better at it, give a bonus on `skill.perception`. The tags `noticing` and `searching` tell the two ways apart.

6. To keep the rolls of a whole skill to yourself, write `passive: hidden` into the skill. A failure then leaves no trace, and a find comes without its roll. A failed roll is the event `noticed-nothing` (`who`, `skill`, `natural`, `bonus`, `total`, `parts`).

## Check

```sh
npx vitest run packages/crpg/test/scene.test.ts apps/studio/test/editor.test.ts   # all green
```

In the Studio hidden things are green squares while you build. In a fight they appear once they are found; point at one to read its text.

## Pitfalls

- Finding a trap only shows it. Traps don't go off yet.
- Heroes only look around in a fight; outside of it nothing is noticed in passing yet. `notice(w, who, squares, map)` is ready for it.
- With a skill that the game has dropped, a thing can only be shown by a story.
