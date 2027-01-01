# Add something to read: a letter, a note, a diary

Use this for everything the party picks up only for the words on it. It does not lie in the bag. It goes into the library, the third page of the screen World, and can be read there at any time. A message says so when it is picked up, and a dot marks it until somebody has read it. The library keeps it under the act of the story it was found in.

## Files

| File | What you do there |
|---|---|
| `content/items/<name>.yaml`, or an item in `stories/<name>/*.yaml` | The thing, with `note: true` |
| `scenes/<scene>.yaml` | Where it is found: [add-loot.md](add-loot.md) |
| `game.yaml`, `settings:` | `acts`: the acts of the story, with their names |
| `stories/<name>/*.yaml` | The effect `begin-act`, where the next one begins |

## Steps

1. Give the item `note: true`. Its `text` is what stands on it:

   ```yaml
   id: item.torn-letter
   name: Torn Letter
   slot: none
   note: true
   text: |-
     Do not wait for me at the bridge.

     The rest of it is missing.
   ```

   Lines and empty lines stay as you write them. In a story the same field works, and there the `summary` is what stands on it: `{ id: item.torn-letter, name: Torn Letter, note: true, summary: Do not wait for me at the bridge. }`. If the item is in both, the one in `content` counts for the player.

2. Put it somewhere: `items` in a chest, `loot` on an enemy, `{ give: item.torn-letter }` in a dialogue, or the stock of a merchant.

3. In a chest it shows as a scroll, unless it [has a picture of its own](draw-an-item.md). The library writes down the scene and the day. The place where something was found last comes first, and in it the newest note.

4. Name the acts of the story, in their order. The game begins in the first one:

   ```yaml
   # game.yaml
   settings:
     acts: { prologue: Prologue, war: The Long War }
   ```

   Where another act begins, a story says so. It works wherever effects do:

   ```yaml
   effects: [{ do: begin-act, with: { act: war } }]
   ```

   What is found from then on stands under the new act, and the newest act is on top. An act in which nothing was found does not show. Without `acts` the library is one list, sorted by places.

5. A story asks for it as for every other item. `held`, `obtained` and `take` work as if it lay in the bag, and so do `with-item` and `key-item` on an object. This lets people talk about a note as soon as somebody has picked it up (in a reaction):

   ```yaml
   when: { held: item.torn-letter }
   effects: [{ say: bark.about-the-letter }]
   ```

6. To let somebody say a word when the player has read it, wait for `has-read`. It happens once per note, when the page is closed again. Written over several barks or lines with their own `when`, each companion has an opinion of their own:

   ```yaml
   when: { happened: has-read, with: { item: item.torn-letter } }
   once: true
   effects: [{ say: bark.what-a-letter }]
   ```

## Check

```sh
pnpm validate                                              # a note without words, or one that can be worn, used or is meant for sale
pnpm story check <folder>                                  # an act that is not in the settings
npx vitest run packages/crpg/test/notes.test.ts apps/studio/test/found-notes.test.ts  # acts, chest, talk, save
pnpm hands library                                         # with a controller, after a build of the Studio
pnpm dev                                                   # pick it up, then Shift and J
```

## Pitfalls

- A scroll with a spell is no note: it is used, so it belongs into the bag. See [add-scrolls-and-wands.md](add-scrolls-and-wands.md).
- A sign on a wall is no item either. Give the thing a text or a dialogue.
- If the story takes the note away, its words stay in the library. The page says that the party no longer has it.
- An item that becomes a note later needs no step in `saves.ts`. In an older save it moves from the bag to the library by itself, without a place and a day.
- A second copy of the same item is no second note. Two letters are two items.
- The ids of acts stay, for saves know them. Their names can change at any time. An act that is taken out of the settings counts as the first one, and so does everything in saves from before there were acts.
- What a story gives in the same step as `begin-act` belongs to the new act, whichever effect comes first.
- A page of your own gets the documents as `acts` of the page `library`, see [replace-a-page.md](replace-a-page.md).
- In code: `fileNotes(world, content, place)`, `readNote(world, item)`, `notesOf(world, content)` and `libraryOf(world, content, acts)` in `packages/crpg/src/notes.ts`. The papers lie in the container `notes`, and what is known of them in `world.notes`. The act that runs is `world.act`.
