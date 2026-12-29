# Explain a word of the rules, or what a button is for

Use this when a text says "flat-footed" and nobody has told the player what that is, or when a button needs a sentence. A word with an explanation has a color wherever it stands in a text. A press on it opens a small card, and the words on the card open the next one. All words stand in the options under "Words".

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/terms/<name>.yaml` | One file for each word. In a game or a mod: `content/terms` |
| The page that shows a text | Puts it into `<Told>` |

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
pnpm dev    # options, "Words", or a page with your text
```

## Pitfalls

- One or two sentences, and what it does to the player. The rulebook has the rest.
- Do not take everyday words as a spelling: "held" is a condition, and also what a hand does.
- A word is marked once in each text, where it stands first.
- What only the story knows is no word of the rules. It would be in the list from the beginning: put it into the journal.
- Something that can be held or dragged with a finger already has `data-holds`, and no explanation comes then.
