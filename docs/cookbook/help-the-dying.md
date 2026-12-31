# Help the dying

Use this to say whether and how heroes keep a dying friend from bleeding to death without magic. Without it everybody can do it as in the rulebook, with the skill Heal.

## Files

| File | What you do there |
|---|---|
| `game.yaml`, under `settings`, or `stories/<name>/settings.yaml` | `first-aid`: `rulebook`, `none`, or an action |
| `content/actions/<name>.yaml` | Only for a way of your own: an action with `aid` |
| `packages/rules-data/content/items/healers-kit.yaml` | The healer's kit. Put it into chests and shops |

## Steps

1. In the rulebook it is a standard action: a check with Heal against 15, on a friend beside you. It allows an attack of opportunity. A healer's kit gives +2, and each try uses up one of its ten. Whoever is helped stays on the ground, but bleeds no more, also not from wounds with the tag `bleed`. A failure changes nothing, one can try again.
2. To have none, so that only magic and potions help:

   ```yaml
   # game.yaml
   settings:
     first-aid: none
   ```

   The default is `rulebook`. A level of difficulty can say it too.
3. For a way of your own write an action with `aid`, and name it in the settings: `first-aid: action.field-surgery`.

   ```yaml
   id: action.field-surgery
   name: Field Surgery
   text: Quick, ugly, and it holds.
   cost: full-round
   target: { kind: creature, who: allies, range: touch }
   provokes: true
   aid:
     skill: skill.survival
     dc: 12
     ends: [bleed]
     tools: { tag: healers-kit, bonus: 4, spent: true }
   worth: 1
   glyph: heart
   ```

   | Field | What it does |
   |---|---|
   | `skill`, `dc` | The check |
   | `ends` | Conditions with these tags end with it |
   | `tools` | A thing with this `tag` gives a `bonus`. `spent`: each try uses up one charge |
   | `spares` | A rule of the house, see the next step |
4. To make first aid worth it in a game where heroes always get up again, let it spare them the injury. Whoever got it, and no new wound since, gets up unhurt after the fight. It can then also be given to somebody who lies there but bleeds no more.

   ```yaml
   # content/actions/first-aid.yaml
   change: action.first-aid
   text: A Heal check against 15 stops the bleeding of a fallen friend beside you, and spares them the injury after the fight. A healer's kit helps. It allows an attack of opportunity.
   aid: { spares: true }
   ```

   With `falling: second-time` it also saves whoever was injured already. The spell Stabilize only stops the bleeding.
5. Nothing else has to be done. The action shows up for everybody on the side of the dying, as long as somebody lies there bleeding, and is gone afterwards. Animals and mindless creatures do not know how. One that does, such as a dog of the monks, gets the rule `knows-aid`: `rules: [{ rule: knows-aid, set: true }]` in one of its features.
6. The player sees how urgent it is, without any work of yours. In a fight it stands over a fallen friend how it is with them: `−5 / −14` is five below zero, with the end at fourteen, and below it the chance to stabilize at the start of their next turn. Whoever bleeds no more is `Stable`. The card at the pointer, the portrait and the symbol of the condition say the same in words, with the name of your action. With `falling: injured` or `unhurt` the words say that nobody dies in this fight, and the bar is orange instead of red.

## Check

```sh
npx vitest run packages/rules-data/test/aid.test.ts   # all green
pnpm validate                                         # tells if first-aid names an action that is not there
```

In a fight, let a hero fall below 0. The others have **First Aid** in the bar. Point at the fallen one: the die shows the chance. That also works while an enemy stands on them: what is aimed goes to the one of the two it is for.

## Pitfalls

- With `falling: injured` or `unhurt` nobody of the party dies in a fight, with or without first aid. It then changes nothing for them, only for allies who can die, unless the action says `spares: true`.
- `start-combat` on its own knows no first aid. `prepare` and `beginFight` with settings do; in code of your own call `setAid(w, 'action.first-aid')`.
- Do not list the action in a class or a feat. The setting offers it to everybody.
