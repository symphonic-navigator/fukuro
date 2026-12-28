# Take control away from somebody

Use this for fear, charm, domination, confusion, rage, a siren who calls, a puppet master: whenever somebody no longer does what they want. It works for heroes and for enemies in the same way. The computer steers them, and the player reads who it is, why, and for how long.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/conditions/<name>.yaml`, or `content/` of your game | The condition, with the rule `control` |
| `packages/rules-data/content/spells/<name>.yaml` | The spell or ability that puts it on somebody |
| `packages/rules-data/test/control.test.ts` | A test with numbers from the rulebook |
| nothing in `packages/rules/src`, `packages/mind/src` or the interface | |

## Steps

1. Look whether the condition is there already: `frightened`, `panicked`, `cowering`, `shaken`, `charmed`, `dominated`, `confused`, `berserk`, `called`, `sent-away`. Then go on with step 3.

2. Write the condition. One rule says what they do:

   | `set` | What they do | On whose side |
   |---|---|---|
   | `flees` | Run from whoever has caused it, and from enemies. Without a way out they fight, if they still can | their own |
   | `comes` | Go to whoever has caused it | their own |
   | `berserk` | Strike at whoever has caused it. If that is nobody else, at whoever is closest, friend or enemy | nobody's |
   | `serves` | Fight for whoever has caused it. Who serves a hero is played by the player | that of the other one |
   | `befriended` | Stand aside. Enemies of the party who do this no longer count: if nobody else is left, the fight is won and they leave | their own |

   <!-- from: packages/rules-data/content/conditions/called.yaml -->
   ```yaml
   rules:
     - { rule: control, set: comes }
     - { rule: can-attack, set: false }
     - { rule: can-cast, set: false }
   ```

   `text` is what the player reads about it. Give it `kind: condition`: that ends it with the fight, see [say-what-ends-with-a-fight.md](say-what-ends-with-a-fight.md).

3. Put it on somebody with a spell. `duration` is what the player reads as "3 more rounds". `wary` is a bonus on the save for whoever fights against the caster already:

   <!-- from: packages/rules-data/content/spells/charm-person.yaml -->
   ```yaml
   save: { type: will, effect: negates, wary: 5 }
   ```

   A number of rounds that is rolled needs the handler `for-rounds`, see `cause-fear.yaml`.

4. Say how they get out of it earlier. These handlers are there:

   | Handler | What it does |
   |---|---|
   | `save-to-end` | A new save, such as at every start of a turn |
   | `break-trust` | A blow from the friend or their side ends it |
   | `worsen` | Fear on top of fear becomes a worse fear |
   | `confusion` | Throws d100 every turn and puts one of two conditions on for it |

5. Whoever writes a handler of their own asks the world, never `side` or `controller` of a creature. Those say where somebody belongs, not what they do now:

   ```ts
   w.controlOf(id)   // null, or { kind, by, feature, instance }
   w.sideOf(id)      // on whose side they are now
   w.handOf(id)      // "player" or "ai": who steers them now
   ```

   In the interface it is `steeredBy(state, content, id)`, and `plightOf(w, id)` has the words for the player.

## Check

- `pnpm validate` finds nothing. It also says when enemies cannot judge the new spell: [let-enemies-use-an-ability.md](let-enemies-use-an-ability.md).
- `npx vitest run packages/rules-data/test/control.test.ts packages/mind/test/control.test.ts` passes, with your test in it.
- In the Studio, cast it. The face in the order of turns carries a sign, the ring on the ground has the colour of the new side, and the card of a hero says how long.

## Pitfalls

- An aura cannot set `control`. It would have to know who is a friend before it knows who is a friend. Let the aura put a condition on whoever comes near.
- If several have hold of somebody, the first in this order counts: `flees`, `comes`, `berserk`, `serves`, `befriended`.
- `befriended` without `can-attack: false` still allows attacks of opportunity.
- What rests on more than one condition, as confusion does, needs the tag `confusion` on each of them. The player then reads one name, and all of them end with the fight.
- Nobody runs out of the scene from fear: the party wants them back. Those who flee by their own will still do, see [say-how-enemies-think.md](say-how-enemies-think.md).
- To lose a companion for good is something else: [lose-a-companion.md](lose-a-companion.md).
