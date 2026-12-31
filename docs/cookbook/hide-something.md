# Hide something

Use this for secret doors, treasures and clues: anything the heroes must notice in passing or search for.

## Files

| File | What you do there |
|---|---|
| `scenes/<scene>.yaml` | Add an entry to `secrets`. Or use the Studio: Things and trees, Hidden thing |
| `game.yaml` | `noticing`, if everybody shall have only one try at each level |
| `game.yaml` | `noticing-through-doors: false`, if nobody shall notice from inside of a house what lies outside, or the other way round |
| `stories/<name>/*.yaml` | Only if a story shows it by itself: the effect `show-secret` |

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

   A find pops up large in the picture: who has noticed it, the `name`, and the `text` below it. So write a `text` that can be read at a glance. The place glows, the camera shows it ([point-the-camera.md](point-the-camera.md)), and the sound `found` is heard. A trap comes in red. It goes by itself, or with a click, Esc or B on the controller. The rolls lie beside the figure and stand in the log. Nobody has to wait for them. To show it another way, replace the piece `moment`: [replace-a-piece-of-the-screen.md](replace-a-piece-of-the-screen.md).

   Shall everybody have one try, and another one after the next level? That is a rule for a whole game:

   ```yaml
   # game.yaml
   settings:
     noticing: once-a-level   # the default is every-10-feet
   ```

   As soon as one of the party sees the place from within `range`, everybody within 30 feet of them rolls, once for each thing. The best roll finds it. Whoever fails may try again after their next level, when they come by. The distance counts for nothing here: `dc` is what they roll against. It goes for traps too, and searching in a fight stays as it is.

   With `dc: 5` a hero with a bonus of 1 finds a thing in 17 of 20 cases, two of them in 98 of 100. The same two find one with `dc: 15` in 58 of 100, and then have to wait for a level.

   Nobody looks through walls. Through an open door they do, as in the rulebook. Shall a house be a place of its own, so that one has to go outside to find what lies behind it? That is a rule for a whole game, too:

   ```yaml
   # game.yaml
   settings:
     noticing-through-doors: false   # the default is true
   ```

   There is nothing to mark: a house is wherever a roof is, and the rain knows those already ([make-weather.md](make-weather.md)): `shelter(x, y)` of the landscape, or `roofs` of the scene. Squares side by side under a roof are one house, on all its floors. Whoever is in it rolls only for what is in it, in fights too, and nobody outside rolls for that. Traps are an exception: they are noticed through the door as well. For code: `houseAt(ground, place)` in `packages/crpg/src/houses.ts` gives the number of the house, or null outside.

   Something to take goes into a chest with `hidden`. Nobody sees or opens it before the secret is found:

   ```yaml
   secrets:
     - { key: digging, name: Fresh earth, text: Somebody has buried something here., at: [12, 5], dc: 8, range: 30 }
   objects:
     - { kind: chest, key: buried-box, name: Buried box, at: [12.5, 5.5], money: 40, hidden: digging }
   ```

3. A story can also show it by itself, without a roll. Use it when somebody tells of it, or when it shall not be found before something has happened:

   ```yaml
   effects: [{ do: show-secret, with: { secret: digging } }]
   ```

   `scene/key` names one in another scene, also where nobody has been yet. With `range: 0` and a `dc` of 40 nobody finds it before the story shows it, and nobody rolls for it in passing. In the text, say where it is. Being told earns no experience.

   In code, for a feature or a test:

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
npx vitest run packages/rules/test/secrets.test.ts packages/crpg/test/noticing.test.ts packages/crpg/test/scene.test.ts apps/studio/test/editor.test.ts   # all green
```

In the Studio hidden things are green squares while you build. In a fight they appear once they are found; point at one to read its text.

## Pitfalls

- For a trap write no secret: [add-a-trap.md](add-a-trap.md). It hides by itself, and it goes off.
- Heroes notice things in passing while they walk and while they fight. Outside of a fight nobody can search: whoever fails every roll on the way there never finds it. Give things that matter a low `dc`. With `once-a-level` this holds even more: nothing the story needs may hang on it.
- After changing `dc`, `range` or the text of something: saves take it over when they are loaded, as long as nobody has found it.
- A chest that nobody has found yet is in the way all the same. Put it beside a tree or a wall, not into a passage.
- A roof on posts, such as that of a market stall, counts as a house. If something is to be seen from below it, leave `noticing-through-doors` as it is.
- With a skill that the game has dropped, a thing can only be shown by a story.
