# Sort what players choose from

Use this when a feat, spell, skill, class feature or item stands under "Other" on a page where somebody chooses, or when it shall be found under another tag.

## Files

| File | What you do there |
|---|---|
| The definition itself, such as `content/feats/<name>.yaml` | One line: `shelf` |
| `apps/studio/src/game/picking.ts` | The order of the groups, in `ORDER`. New heroes and new levels use the same lists |

## Steps

1. Write `shelf`. The first word is the group it stands in. Every word is a tag, the first one too:

   <!-- from: packages/rules-data/content/feats/cleave.yaml -->
   ```yaml
   shelf: [Melee, Damage]
   ```

2. Use words that are there already, as long as one fits: `grep -rh "^shelf:" packages/rules-data/content/feats | sort | uniq -c`. A new word is a new tag, and nothing else has to be done for it. New groups stand behind those in `ORDER`.
3. For the picture on the card add `glyph`, a name from `packages/ui/src/glyphs.ts`.

   The rules carry `shelf` along and never read it. Two tags come from the engine: **Possible now** and, for skills, **Of your class**.

4. Know how the tags work before you add one. Several tags mean all of them: "Melee" and "Defense" shows what is both. A tag shows how many cards would be left with it, and one that would leave none is dark. Y on the controller goes to the tags and back to the card, held it takes all of them off.

5. To use the same bar on a page of your own in the engine, take `TagBar` from `apps/studio/src/gui/making/parts.tsx`, and `sift` for what is left.

## Check

```sh
pnpm validate
npx vitest run apps/studio/test/making.test.ts
```

## Pitfalls

- A tag is for whoever searches, so it says what something is good for. "Damage" helps, "Chapter 5" does not.
- Three tags are plenty. A tag that is on everything finds nothing.
