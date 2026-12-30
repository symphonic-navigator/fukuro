# Add something to read: a letter, a note, a diary

Use this for everything the party picks up only for the words on it. It does not lie in the bag. It goes into the journal, under the quests, and can be read there at any time. A message says so when it is picked up, and a dot marks it until somebody has read it.

## Files

| File | What you do there |
|---|---|
| `content/items/<name>.yaml`, or an item in `stories/<name>/*.yaml` | The thing, with `note: true` |
| `scenes/<scene>.yaml` | Where it is found: [add-loot.md](add-loot.md) |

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

3. Nothing else. In a chest it shows as a scroll, unless it [has a picture of its own](draw-an-item.md). The journal writes down the scene and the day. The place where something was found last comes first, and in it the newest note.

4. A story asks for it as for every other item. `held`, `obtained` and `take` work as if it lay in the bag, and so do `with-item` and `key-item` on an object. This lets people talk about a note as soon as somebody has picked it up (in a reaction):

   ```yaml
   when: { held: item.torn-letter }
   effects: [{ say: bark.about-the-letter }]
   ```

## Check

```sh
pnpm validate                                              # a note without words, or one that can be worn, used or is meant for sale
npx vitest run apps/studio/test/found-notes.test.ts        # chest, talk, save
pnpm dev                                                   # pick it up, then J
```

## Pitfalls

- A scroll with a spell is no note: it is used, so it belongs into the bag. See [add-scrolls-and-wands.md](add-scrolls-and-wands.md).
- A sign on a wall is no item either. Give the thing a text or a dialogue.
- If the story takes the note away, its words stay in the journal. The page says that the party no longer has it.
- An item that becomes a note later needs no step in `saves.ts`. In an older save it moves from the bag to the journal by itself, without a place and a day.
- A second copy of the same item is no second note. Two letters are two items.
- A page of your own gets the notes as well: `notes` and `read` of the journal, see [replace-a-page.md](replace-a-page.md).
- In code: `fileNotes(world, content, place)`, `readNote(world, item)` and `notesOf(world, content)` in `packages/crpg/src/notes.ts`. The papers lie in the container `notes`, and what is known of them in `world.notes`.
