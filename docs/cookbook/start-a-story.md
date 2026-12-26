# Start a new story

Use this when there is no folder yet that your quest or dialogue belongs to.

## Files

| File | What you do there |
|---|---|
| `<folder>/settings.yaml` | The rules of the director, the words of the game, who is there |
| `<folder>/*.yaml` | Everything else. File names are free |
| `<folder>/hooks.ts` | Only if code is needed: [add-a-story-hook.md](add-a-story-hook.md) |

Folders in `packages/story/examples` and `packages/crpg/examples` are checked by `pnpm check` without further ado.

## Steps

1. Write `settings.yaml`. Everything has a default; [the reference](../authoring/story.md) lists it. `casts` are the parties that the validator plays with, each with whoever is on the spot in `here`. The first one is the normal case.

   ```yaml
   # settings.yaml
   id: settings
   vocabulary:
     skills: [diplomacy]
     facts: { level: { kind: number, doc: How experienced somebody is. } }
   casts:
     talker: { party: [hero], facts: { hero: { level: 1 } }, skills: { hero: { diplomacy: 5 } }, here: [character.ann] }
     brute: { party: [hero], facts: { hero: { level: 1 } }, skills: { hero: { diplomacy: null } }, here: [character.ann] }
   ```

   `null` means that somebody cannot even try. A skill that is not listed counts as 0.

2. Write the first character with their dialogue, and give it permanent IDs.

   ```sh
   pnpm story new character ann <folder>
   pnpm story talk character.ann <folder>
   ```

3. Go on with [add-a-dialogue.md](add-a-dialogue.md) and [add-a-quest.md](add-a-quest.md).

4. In a game, this is all of it. Everything is a pure function, and `game` is plain data:

   <!-- from: packages/story/test/cookbook.test.ts -->
   ```ts
   const { content, host, casts } = await loadProject(folder)
   const story = createStory({ content, host })
   let { game } = story.start(casts['gruff'], { seed: 7 })
   let step = story.talk(game, { with: 'character.innkeeper' })
   while (step.status === 'talking') {
     const { lines, options } = step.talk.view // show these
     const picked = options.findLast((o) => o.state === 'open')! // the player decides
     step = story.choose(step.talk, picked.id)
   }
   if (step.status === 'ended' || step.status === 'paused') game = step.commit.game
   // Paused, or after any commit: is there something to do, such as a fight?
   const next = story.next(game)
   const save = story.save(game) // at any time; a conversation that is still open starts again
   ```

## Check

```sh
pnpm story check <folder>
```

## Pitfalls

- People who are not in `here` of any cast are never met, and everything about them is `never-reached`.
- A folder with `hooks.ts` or `host.ts` has to lie where `@fukuro/story` can be found: inside of a package that depends on it, or in its `examples`.
- If content asks for a fact, have a cast for each answer that matters.
- In a browser, import from `@fukuro/story`; `@fukuro/story/node` reads files and is for Node only.
