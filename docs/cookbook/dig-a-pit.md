# Dig a pit

Use this for ground that somebody falls into and has to climb out of: a spell, a hole in a scene, a shaft with something at the bottom. A pit is a [ground](add-a-ground.md) with `deep`.

For a pit that nobody sees until it is too late, and that only costs a fall, take a [trap](add-a-trap.md): `trap.pit`. Whoever fell into that one is out again at once.

Nobody has to see to the rest. Whoever is down fights with those who are down there too. From above one sees and strikes into a deep pit only from close to its edge. They stand up, climb a piece with each move action, fall when they fail badly, and come up when the pit closes. Enemies keep off the edge, climb out by themselves, and dig under their foes. Whoever flies does not notice any of it.

## Files

| File | What you do there |
|---|---|
| `content/grounds/<name>.yaml` | The pit: `deep` |
| `content/spells/<name>.yaml` | The spell that opens it: `pours` |
| `scenes/<name>.yaml` | `ground:` for a pit that has always been there |
| `code/grounds/<name>.ts` | Only for walls of your own: `hollow` in [paint-the-ground.md](paint-the-ground.md) |

In the engine: `packages/rules/src/pits.ts` has the rules, `packages/render/src/hollows.ts` the picture.

## Steps

1. Say how deep it is and how hard to leave. This is that of the rulebook:

   <!-- from: packages/rules-data/content/grounds/pit.yaml -->
   ```yaml
   deep:
     feet: "min(10 * floor(state.casterLevel / 2), 30)"
     climb: { skill: skill.climb, dc: 25 }
     save: state.dc
     edge: 2
   gives: feature.in-a-pit
   glyph: pit
   look: { like: pit, color: "#8a6f52" }
   ```

   | Field | What it says |
   |---|---|
   | `feet` | How deep. A number or a formula, in steps of 5, never less than 10. It is worked out once, when the pit opens |
   | `climb` | The skill and the DC. 5 or more below it, and they fall back |
   | `save` | The DC of the Reflex save when it opens under somebody. Left out: there is none |
   | `edge` | Whoever ends a turn beside it saves too, with this bonus. Left out: the edge is safe |
   | `soft` | The bottom gives way: 10 feet less to fall |

   `state.dc` and `state.casterLevel` come from whoever casts it. A pit of a scene has nobody, so give it numbers. `gives` is needed: that feature keeps them there and has the action that leads out.

2. Let something happen inside. Listeners are those of any ground, and `climbed` is how many feet of the wall somebody has behind them. So the pool only burns those who are still in it:

   <!-- from: packages/rules-data/content/grounds/acid-pit.yaml -->
   ```yaml
   on:
     ground.felt: { handler: harm-bearer, params: { dice: 2d6, type: acid }, when: { not: { at-least: [climbed, 5] } } }
   ```

   | Moment | When |
   |---|---|
   | `ground.fallen` | Somebody has hit the bottom. `feet`: how deep |
   | `ground.climbed` | They touched the walls: they climb, fall back or jump out |
   | `ground.felt` | Once a round, as everywhere |

3. Let a spell open it. `pours` with a duration is all it takes. When the time is over the pit closes, and everybody is back up.

   <!-- from: packages/rules-data/content/spells/create-pit.yaml -->
   ```yaml
   pours: { ground: ground.pit, duration: { rounds: "1 + caster.level" } }
   ```

4. Somebody who climbs well? The rule `climb-speed` is a speed for walls. Whoever has one climbs that far with each move action and takes 10. `feature.climber` gives it to a creature, as fast as it walks:

   <!-- from: packages/rules-data/content/monster-abilities/climber.yaml -->
   ```yaml
   rules:
     - { rule: climb-speed, add: speed.base }
   ```

   A feature can also help with the check: the tag `climbing` is on the roll.

5. Another way out? An action with the tag `gets-loose` is one that enemies try when they are held or down. `needs` greys an action out and says why:

   <!-- from: packages/rules-data/content/actions/climb-out.yaml -->
   ```yaml
   tags: [gets-loose]
   cost: move
   target: { kind: self }
   needs: { when: { not: { has: feature.prone } }, else: has to stand up first }
   handler: climb-out
   ```

6. In a script, `w.state.encounter.positions[who].down` says how many feet below somebody is, and in which zone. `pitOf`, `climbedBy`, `fallIn` and `leavePit` come from `@fukuro/rules`.

## Check

```sh
pnpm validate
npx vitest run packages/rules-data/test/pits.test.ts packages/mind/test/pits.test.ts packages/render/test/hollows.test.ts
pnpm dev    # The soft ground: somebody with all four spells, and enemies to try them on
```

## Pitfalls

- A pit is only as wide as its squares. An ogre needs 10 by 10 feet; whoever does not fit, or has less than half of themselves over it, stays up.
- The picture stops at 7 feet, or nobody at the bottom could be seen. The rules use the real depth.
- Nothing is poured over a pit: oil, fire and a second pit leave its squares alone.
- After a fight everybody is helped out. On the road, whoever falls in takes the fall and what waits below, and is up again.
- The engine asks for `gives`. Without a way out somebody would sit there for good.
