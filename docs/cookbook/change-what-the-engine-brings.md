# Change what the engine brings

Use this when your game wants a longsword that costs more, a class with another table, fewer skills, or none of the content of the engine at all. Everything lies in layers: the engine at the bottom, your game above it, [mods](make-a-mod.md) on top. Whoever lies above wins at the same name. Nobody copies a folder for that, and nobody changes the engine.

## Files

| File | What you do there |
|---|---|
| `content/**/*.yaml` in your game | `change: <id>` for single things, or the same `id` to say it all anew |
| `game.yaml` | `without:` leaves things out, `base: nothing` begins with nothing |
| `scenes`, `scripts`, `music`, `movements`, `interface`, `code` | The same name covers what lies below |
| `packages/rules/src/layers.ts` | How the layers are laid on top of each other. Read it only if a message is not enough |

## Steps

1. Change single things with `change`. What you don't write stays as it is, also when the engine gets a new version.

   ```yaml
   # content/items/longsword.yaml
   change: item.longsword
   price: 30
   weight: null                   # null takes a field away
   weapon: { crit: [18, 2] }      # groups are filled up: damage and the rest of "weapon" stay
   add: { tags: [heirloom] }      # one more entry in a list
   drop: { tags: [heavy-blades] } # one entry less
   ```

   A list without `add` or `drop` is replaced as a whole.
2. Say something anew with the same `id` and a complete definition. Nothing of the old one is left.
3. Leave something out in `game.yaml`: `without: [skill.appraise, leaning.law-and-chaos]`. `school.*` stands for all of a kind. The check names everything that still asks for it.
4. Begin with nothing: `base: nothing` in `game.yaml`. Only the mechanism is left, with the [lists](add-to-the-lists.md) of slots, kinds of damage, schools, coins and light, and `content` brings every class, skill and weapon. [`other-game`](../../apps/studio/test/other-game/game.yaml) is such a game. Without the line it is `base: rules`, everything from the rulebook.
5. Look at who covers whom.

   ```sh
   node ../fukuro/scripts/game.ts . covers
   ```

Ready-made heroes, ways to begin, figures, signs and pictures are content too: [say-what-things-look-like.md](say-what-things-look-like.md). A look of the interface, such as `driftwood`, is covered by a folder of the same name in `interface`.

## Check

```sh
node ../fukuro/scripts/game.ts . covers    # every change you wanted, and no other
node ../fukuro/scripts/game.ts . check     # everything still fits together
```

## Pitfalls

- The creatures in `content` of the engine's repository belong to its demo game. Other games do not get them. Copy the file if you want one.
- `change` needs something below. In one and the same layer, change the definition itself.
- `without` in `game.yaml` leaves out what lies below the game, never something of the game itself.
- Something that saves know and that is gone is put aside in the save, and comes back when it is there again. A class, an ancestry or a creature in a running fight cannot be put aside: [bring-old-saves-up-to-date.md](bring-old-saves-up-to-date.md).
