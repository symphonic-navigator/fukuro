# Let heroes use an ability on the road

Use this when a spell, an ability or an item should work while nobody fights: healing, blessings, potions, scrolls and wands. Also when one works there and should not.

The action bar is always on the screen. What only works in a fight is grey, and says so.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/spells/<name>.yaml`, or `actions/` | Nothing but the action itself. In a game: `content` |
| `packages/rules/src/actions.ts` | `onlyInFight`: the general rule. Only for a new kind of action |
| `packages/crpg/src/deeds.ts` | Who is near enough, how long it takes, how it is done |

## Steps

1. Write the action as always. Nobody has to say that it works on the road: the rules see it. It does, if it is meant for oneself or for friends:

   <!-- from: packages/rules-data/content/spells/bless.yaml -->
   ```yaml
   target: { kind: burst, size: 50, who: allies }
   apply: [{ feature: feature.bless, duration: { minutes: caster.level } }]
   ```

   It waits for a fight, if one of these is true:

   | In the action | Why |
   |---|---|
   | `target.kind` is `cone`, `line` or `square`, or a `burst` with a `range` | It is aimed at the ground |
   | `target.who: enemies`, `damage`, or a `save` without `harmless: true` | It harms somebody |
   | `zone` | It lies on the ground |
   | `duration: combat` in `apply` | It lasts for a fight, and there is none |

2. Whom it can reach follows from `target`:

   | `target.kind` | On the road |
   |---|---|
   | `self` | Done at once |
   | `burst` without a `range` | Done at once, for everybody of the party within `size` |
   | `creature`, `creatures` | Waits for a click on a figure or a portrait. A touch reaches 30 feet, because people come close if they are wanted |

3. In code, ask `kit` what somebody can do and why not, `deedAim` whom it can be meant for, and let `doDeed` do it. All three return plain data and change nothing:

   <!-- from: packages/crpg/test/deeds.test.ts -->
   ```ts
   const done = doDeed(world, deps, 'dagna', cure, ['brana'])
   ```

4. How long an effect lasts needs nothing: the clock of the world counts on, also between fights. Round by round, a standard or a move action costs half of the way somebody could walk, a full round all of it.

## Check

```sh
npx vitest run packages/rules-data/test/road.test.ts packages/crpg/test/deeds.test.ts
pnpm dev     # open night-at-the-well, press Play, choose the cleric, press X, go to the healing spell, Enter, click on somebody
```

- The symbol is bright while walking around, and the card above it has no "Not now".
- Escape puts it away, and nothing is used up.

## Pitfalls

- An attack in the row begins a fight, so it waits for a click on an enemy.
- Maneuvers, tactics and a full attack are never of use on the road.
- Healing that also harms the undead has `damage` and waits for a fight. Make two actions of it, as the cleric's channeling does.
- Attacks of opportunity and concentration do not exist without a fight. Don't test for them.
