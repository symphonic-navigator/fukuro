# Say what a feature comes to

Use this when a feat, a class feature or a handler of yours leans on the hero, such as on the Dexterity bonus or a class level. Players see in brackets what it comes to for them: "(+2 attacks of opportunity per round, from Dexterity bonus +2)". It stands on the screens for a new hero and a new level, and on the page **Feats**. Under **What changes** they see what a level makes of it.

You do not write the number down. It is read from the values by which the feature works. What you may have to add is a word.

## Files

| File | What you do there |
|---|---|
| the feature in `content` | Write its values as values: `"max(0, mod.dex)"` |
| `packages/rules/src/registry.ts`, or `stats` and `rules` of your content pack | `word`: what a stat or a rule is called behind a number |
| a handler | `amounts`: which of its params are numbers a player wants to know |
| `packages/rules/src/comes-to.ts` | How it is read. It names no content |
| `apps/studio/src/game/brackets.ts` | The same for the screens, and what grows |

## Steps

1. Modifiers, rules, uses, damage reduction, companions, and the abilities a feature brings (damage, healing, DC, how long, what they switch on or put on somebody) need nothing from you.

2. A new stat or rule gets a `word`, as it stands behind the number. Two words if one is different from many. In a family `{}` is the last part of the name.

   ```ts
   'opportunity-attacks': { word: ['attack of opportunity per round', 'attacks of opportunity per round'], default: 1, doc: '…' },
   'resist.': { word: 'resistance to {}', doc: '…' },
   ```

   A rule that puts one value in the place of another says so with `instead: ['mod.dex', 'mod.str']`. A rule whose points each count for a value says `each: 'class.cleric'`.

3. A handler says with `amounts` what its params mean. Give the values as they are written; they are worked out for you, and left out if they do not lean on the hero.

   ```ts
   amounts: ({ dice, times, bonus }) => [{ is: 'damage', dice, times, bonus }],
   ```

   | Write | Reads as |
   |---|---|
   | `{ is: 'damage', dice, times, bonus }` | 2d6+1 damage |
   | `{ adds: value, to: 'on the check' }` | +3 on the check |
   | `{ lasts: value }` | lasts 3 rounds |
   | `{ gives: feature, state, dc }` | what that feature comes to with this state, and the save DC |

## Check

- `npx vitest run packages/rules-data/test/comes-to.test.ts apps/studio/test/brackets.test.ts`. The first one fails for every feat and class feature that leans on the hero and says nothing.
- In the Studio press Play, then Shift K, and look at the feature.

## Pitfalls

- Values about a moment, such as how many friends stand beside somebody, are left out: nobody can say them beforehand.
- What comes only on a later level is not told before. So a test wants a hero of that level.
- When it counts stands before the number, by the tags of `when`. What is excluded with `not` is not said.
- A feature that is only looked at is put on a copy of the game first. The game itself never changes.
