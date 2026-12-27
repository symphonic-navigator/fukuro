# See and change a quest in the Studio

Use this when somebody wants to see a whole quest at a glance, or write one with clicks. And when the story engine has got a new condition or effect that shall be chosen there. As text: [add-a-quest.md](add-a-quest.md).

**What people can do there:**

- **Quests** in the bar at the top lists the quests of every story. Ctrl + K finds them by name as well.
- The page shows the quest as a picture: every step, where it leads, every end. Below it stand the beginning, the people it needs, the steps, the ends, and what makes it too late. A click in the picture goes there.
- Click on any words to change them. Click on a condition ("done when …") or on what happens to choose something else.
- "Through …" names the lines that make a condition true, and leads to them. A yellow dot means that nothing in the story does it yet.
- A new step, objective or way on asks only for words, such as "Mend the nets". It makes a flag of its own, `state.mend-the-nets`. Later a line of a conversation sets it, or you choose another condition.
- **New quest** begins a file of its own with one step and one end. It is marked **only planned**: what is missing in it is a note, not a mistake, and the game still loads.
- **Undo** and Ctrl + Z take back changes of the page, Ctrl + S saves. **Text** shows the same quest as YAML. Comments and the order in the file stay.

## Files

| File | What you do there |
|---|---|
| `apps/studio/src/phrases.ts` | The conditions and effects that can be chosen: `CONDITION_FORMS`, `EFFECT_FORMS` |
| `apps/studio/src/ui/Phrase.tsx` | The fields of each of them |
| `apps/studio/src/screenplay.ts` | The same in words: `wordsOf`, `deedOf` |
| `apps/studio/src/quests.ts` | What the page knows about a quest, and the steps that change more than one field |
| `apps/studio/src/yaml-edit.ts` | Changes one place of a YAML text and leaves the rest as it is |

## Steps

1. A new condition or effect needs its words first: add them to `wordsOf` or `deedOf`. It then shows on the page, and can be changed there as text.
2. To let people choose it, give it a name in `CONDITION_FORMS` or `EFFECT_FORMS`, recognize it in `formOf` or `effectFormOf`, and say in `firstOf` or `firstEffect` what it begins with. `null` there means that this story has nothing to choose from.
3. Give it its fields in `Fields` or `EffectFields`. `Pick` is a list, long ones get a search by themselves.
4. If it makes something true that a quest can wait for, name it in `causesOf`, so that "Through …" finds it.
5. A new field of a quest needs a place on the page (`ui/Quest.tsx`). Change it with `change({ at: ['field'], set: value })`; `set: undefined` takes it out of the file.

## Check

```sh
npx vitest run apps/studio/test/quests.test.ts apps/studio/test/yaml-edit.test.ts
```

Then `pnpm dev`, **Quests**, "The Dry Cellar".

## Pitfalls

- The page writes permanent IDs itself, so what is made there needs no `pnpm story stamp`. What you add as text still does.
- Whether a quest can get stuck is only said by `pnpm story check <folder>`. Run it when a quest is no longer only planned.
- A form never drops what it does not know. If a condition has a field that the form has no place for, `formOf` has to give back `text`.
- A built Studio, such as one that is put online, shows quests to read.
