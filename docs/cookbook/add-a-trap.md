# Add a trap

Use this to lay a trap: a pit in a corridor, an arrow behind a chest, a glyph on a door. Also to write a trap of your own.

Nobody has to see to the rest. Whoever comes close may notice it. Then all of them stop, and it is marked on the ground from then on. The party walks around it. If there is no way around they stop before it, and a label says what it would cost and offers to disarm it. Until somebody notices it, nothing gives it away, not even the way they take.

## Files

| File | What you do there |
|---|---|
| `scenes/<name>.yaml` | `traps:` lays them. Or use the Studio: Place, Traps |
| `content/traps/<name>.yaml` | A kind of trap. `pnpm new trap "Name"` writes one |
| `scripts/<name>.ts` | Only if no [handler](../authoring/reference.md#handlers-for-moments) does what you want |

## Steps

1. Lay one. The engine brings those of the rulebook: `trap.arrow`, `trap.javelin`, `trap.pit`, `trap.spiked-pit`, `trap.swinging-axe`, `trap.burning-hands`.

   <!-- from: scenes/hall-of-old-tricks.yaml -->
   ```yaml
   - { key: pit, trap: trap.pit, at: [9, 6], size: [2, 2], notice: 12 }
   ```

   | Field | What it says |
   |---|---|
   | `key` | Its name for stories and levers. No secret and no object may have the same |
   | `at`, `size`, `turn`, `round`, `height` | What sets it off: the middle, and how wide and deep. The middle of a single square is at `.5` |
   | `squares` | Or one by one: `["9,6", "9,7"]` |
   | `guards` | Or the key of a chest or a door. Whoever opens or breaks it sets it off. Then it needs no squares |
   | `area` | Where it hits, if that is not the same: `{ at, size, turn, round, squares }` |
   | `notice`, `disarm` | Other DCs than the trap itself says |
   | `known` | `true`: everybody sees it from the beginning |
   | `is` | `armed`, `disarmed` or `sprung` when the party comes for the first time |

   In the Studio pick a trap and drag a rectangle, or click on a square, a chest or a door.

2. A lever can arm, disarm or set it off, and so can a story:

   <!-- from: scenes/hall-of-old-tricks.yaml -->
   ```yaml
   - { key: lever, kind: lever, name: A rusty lever, at: [15.5, 2.5], does: [{ set: dart-wall, to: disarmed }] }
   ```

   ```yaml
   effects: [{ do: show-secret, with: { secret: dart-wall } }]                 # somebody tells of it
   effects: [{ do: set-object, with: { object: dart-wall, to: disarmed } }]    # somebody has seen to it
   ```

   The story hears of it as of a door: the event `object` with the key of the trap and `disarmed` or `sprung`.

3. Write your own kind.

   <!-- from: packages/rules-data/content/traps/arrow.yaml -->
   ```yaml
   notice: { dc: 20 }
   disarm: { dc: 20 }
   cr: 1
   on:
     trap.sprung: { handler: trap-attack, params: { attack: 15, dice: 1d8+1, type: piercing, critical: { times: 3 }, ranged: true } }
   ```

   | Field | What it says |
   |---|---|
   | `notice` | `skill` (perception), `dc`, `range` in feet (30), and `passive` as in [hide-something.md](hide-something.md) |
   | `disarm` | `skill` (disable-device), `dc`, and what it costs in a fight (`full-round`). Without it nobody can disarm it |
   | `magic` | `true`: only somebody with the rule `disarms-magic-traps` can, such as a rogue with Trapfinding |
   | `cr` | How dangerous it is. Whoever disarms it earns what such a creature is worth, once |
   | `hits` | `whoever` set it off, or `everybody` in its area |
   | `in` | `floor`, or `air`: then whoever flies sets it off too |
   | `resets` | Rounds until it is ready again. Without it, it goes off once |
   | `avoid` | `false`: people walk over it although they know of it |
   | `on` | What happens. The bearer is whoever it hits |
   | `look` | `color`, or `like` for a [paint](paint-the-ground.md) of your own. Without it: a bright plate |

   `trap-attack` strikes at armor class, `trap-fall` is a pit with or without spikes, and `harm-bearer` does damage with a save.

4. No handler fits? Write a script.

   <!-- from: apps/studio/test/other-game/scripts/blow-off.ts -->
   ```ts
   export const blowOff = defineScript({
     name: 'blow-off', at: 'trap.sprung', doc: 'Steam for as many times as "left" says, then only a sad whistle.',
     params: { dice: { kind: 'text', doc: 'What it does.', default: '1d6' } },
     run(ctx) {
       const left = Number(ctx.instance.state['left'])
       if (left <= 0) return ctx.note('only whistles')
       ctx.instance.state['left'] = left - 1
   ```

   | Moment | When |
   |---|---|
   | `trap.triggered` | Somebody is about to set it off. `prevented: true`: it stays quiet |
   | `trap.sprung` | It has gone off. Once for each it hits |
   | `trap.disarmed` | Somebody has made it harmless |

   Features hear them as well. `ctx.traps` lays, sets and springs traps from any script: `lay`, `set`, `spring`, `at`.

5. Better at it, or safer? Checks to find or disarm a trap have the tag `trap`, those to disarm also `disarming`. Damage, saves and attacks of a trap have the tag `trap`. Give a feature `when: { tag: trap }`, as Trap Sense does.

## Check

```sh
pnpm check                 # in a game
npx vitest run packages/rules-data/test/traps.test.ts packages/crpg/test/traps.test.ts apps/studio/test/traps.test.ts    # in the engine
```

Then play `scenes/hall-of-old-tricks.yaml`, or your own scene: walk past it, walk into it, disarm it.

## Pitfalls

- Failing by 4 or less changes nothing, and one can try again, unless the game gives everybody [one try](give-everybody-one-try.md). Failing by 5 or more sets it off.
- Each hero looks for it once at each distance, as with every hidden thing, or once at each level if the game says so (`noticing`). Whoever fails every roll walks into it. That is the game. A trap that would kill a hero of this level needs a low `notice` or a warning.
- Outside of fights only the party sets traps off. Whoever lives there knows where not to step. In a fight everybody can be pushed into one.
- Never put something into the text of a trap that players may not know: they read it as soon as it is noticed.
- `careful: false` in the settings of a game: they still stop when they notice one, but no longer go around it.
- What a quest needs may lie behind a trap, but do not let a story wait for `disarmed`: it may be `sprung`.
