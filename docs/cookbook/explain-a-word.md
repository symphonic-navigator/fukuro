# Explain a word of the rules, or what a button is for

Use this when a text says "flat-footed" and nobody has told the player what that is, or when a button needs a sentence. A word with an explanation has a color wherever it stands in a text. A press on it opens a small card, and the words on the card open the next one. All words stand in the options under "Words".

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/terms/<name>.yaml` | One file for each word. In a game or a mod: `content/terms` |
| The page that shows a text | Puts it into `<Told>` |
| `packages/ui/src/words.ts` | Walks from word to word with a controller. You change nothing here for a new page |
| `apps/studio/src/gui/Notes.tsx` | The card |

## Steps

**A word**

1. `pnpm new term surprised` makes the file. Or write it:

   ```yaml
   id: term.surprised
   name: Surprised
   text: Has not noticed the enemy when the fight begins, and loses the first round.
   also: [surprised, taken by surprise]
   ```

2. `also` lists the other spellings, exactly as they stand in texts. Capital letters count: "Will" is a save, "will" is not.
3. Is it a condition, a skill or anything else that has a text already? Then point there and write no text:

   ```yaml
   id: term.webbed
   name: Webbed
   of: feature.webbed
   also: [webbed]
   ```

4. A game says one of ours anew with the same `id`: [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

**A text on a page**

```tsx
import { Told } from '@fukuro/game/ui'

<p><Told>{about.text}</Told></p>
```

It works inside of a button too: a press on the word opens the card, a press beside it is for the button. `<Facts>` and `<ItemCard>` do it by themselves.

**How a page gets the words with a controller**

There is nothing to do besides `<Told>`. As soon as a window, a page or a dialog shows a marked word, the line at the bottom offers "Explain words" on the right stick, held:

| Button | Key | What it does |
|---|---|---|
| Right stick, held | C, held | Opens the card of a word: first one of what the light is on, then one of a text beside the lists |
| Cross or left stick | Arrows | To the next word that way. The page scrolls along |
| A | Enter | Into the card, to its own words. There: explains that one |
| B | Esc | One step back: the card before, out of the card, away |
| Right stick, pressed | C | Away at once |

The page has to be one the controller knows:

1. The text lies inside of the element with `data-ui-window`, or inside of a dialog (`<dialog>` or `role="alertdialog"`). That also holds for a page that fills the screen.
2. The screen around it shows `<Notes />` once. The Studio and the finished game do. A frame of your own needs it too.
3. The page has no `hold` of its own on the right stick. A short press, `data-ui-key="rs"`, stays free for the page.

The text itself needs no place for the light. Do not make a button out of it, and do not give words a `tabindex`.

**What a button is for**

Give it a `title`. Nothing else is needed:

| Hand | When it shows |
|---|---|
| Mouse | rests there |
| Keyboard, controller | the light stays there for a moment |
| Finger | stays there. The button is not pressed then |

A key in brackets, such as `title="Take it back (Z)"`, is shown as the key that the player has put there. Alone it is `<Key>Z</Key>`. Never write `<kbd>` yourself.

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/terms.test.ts packages/ui/test/terms.test.ts
pnpm --filter @fukuro/studio build && pnpm hands "word of the rules"    # reads words with two simulated hands
pnpm dev    # options, "Words", or a page with your text
```

## Pitfalls

- One or two sentences, and what it does to the player. The rulebook has the rest.
- Do not take everyday words as a spelling: "held" is a condition, and also what a hand does.
- A word is marked once in each text, where it stands first.
- What only the story knows is no word of the rules. It would be in the list from the beginning: put it into the journal.
- Something that can be held or dragged with a finger already has `data-holds`, and no explanation comes then.
