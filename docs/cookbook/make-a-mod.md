# Make a mod

Use this to lay something over a game that is not yours, or that should stay as it is: new weapons, a changed story, another look, other rules of the house. A mod is a folder like that of a game, with `mod.yaml` in place of `game.yaml`.

So far mods are laid on top with a command. A page where players switch them on does not exist yet.

## Files

| File | What you do there |
|---|---|
| `mod.yaml` | Who the mod is, what games it is for, and `settings`, `without`, `experience` as in `game.yaml` |
| `content`, `scenes`, `stories`, `scripts`, `music`, `sounds`, `movements`, `interface`, `code` | As in a game. Bring only what is new or different |
| `stories/<name>/` | With the name of a story of the game: laid over that story. With a new name: a story of its own |
| `apps/studio/test/other-mod/` | The smallest one that works |

## Steps

1. Make a folder with `mod.yaml`.

   ```yaml
   # mod.yaml
   id: brass
   name: Brass and Steam
   version: 0.1.0
   games: [my-game]              # without this line it is for every game
   settings: { night: all }      # counts above the game and its stories
   ```

2. Everything new carries the id of the mod: `item.brass-lantern`, `scenes/brass-hall.yaml`. So it never meets something of the game or of another mod. The check says which name it wants. States of a story carry it too: `state.brass-tea-offered`.
3. Change what is there with `change`, `add` and `drop`: [change-what-the-engine-brings.md](change-what-the-engine-brings.md). It works for definitions and for whatever has an `id` in a story:

   ```yaml
   # stories/beginning/gatekeeper.yaml
   change: character.gatekeeper
   name: The Polite Gatekeeper
   ```

4. Files without an id, such as scenes and lists of tracks, are covered as a whole by a file with the same name. In `scripts`, a script with the same name covers the one below. In `code`, a show, panel or page with the same name covers the one below.
5. Play the game with it. Several mods: repeat `--with`. The last one lies on top.

   ```sh
   node ../fukuro/scripts/game.ts ../my-game dev --with .
   ```

## Check

```sh
node ../fukuro/scripts/game.ts ../my-game covers --with .    # what the mod covers
node ../fukuro/scripts/game.ts ../my-game check --with .     # the game with the mod, playthroughs too
```

## Pitfalls

- `id` in `mod.yaml` never changes. Saves know it.
- Saves know the mods they were played with. If one is missing, the player is told before the save opens. What only the mod knew is put aside, not deleted, and is back when the mod is.
- With a mod on top the Studio still writes into the folder of the game.
- Lists in stories, such as the nodes of a dialogue, are replaced as a whole. To add one line to a dialogue: [change-a-dialogue-from-outside.md](change-a-dialogue-from-outside.md).
- `story check` does not know new words from the `words.ts` of a mod in stories of the game.
- If the code of a mod breaks, the game goes on with what lies below.
