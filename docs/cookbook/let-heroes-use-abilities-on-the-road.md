# Let heroes use an ability on the road

Use this when a spell, an ability or an item should work while nobody fights: healing, blessings, potions, scrolls and wands, spells that harm or lie on the ground, and blows that begin a fight, such as a charge. Also when one works there and should not.

The action bar is always on the screen. What only works in a fight is grey, and says so.

## Files

| File | What you do there |
|---|---|
| `packages/rules-data/content/spells/<name>.yaml`, or `actions/` | Nothing but the action itself. In a game: `content` |
| `packages/rules/src/actions.ts` | The general rules: `onlyInFight`, `isHarmful`, `needsSquares`. Only for a new kind of action |
| `packages/crpg/src/deeds.ts` | Who is near enough, how long it takes, how it is done |
| `packages/crpg/src/strike.ts` | Everything that harms or is aimed at the ground: whom it strikes, and what comes of it |
| `apps/studio/src/story/strike.ts` | Aiming it, with the same `Commander` as in a fight |

## Steps

1. Write the action as always. Nobody has to say that it works on the road: the rules see it. It does, if it is meant for oneself or for friends:

   <!-- from: packages/rules-data/content/spells/bless.yaml -->
   ```yaml
   target: { kind: burst, size: 50, who: allies }
   apply: [{ feature: feature.bless, duration: { minutes: caster.level } }]
   ```

   What harms, or is aimed at the ground, is aimed on squares as in a fight. It needs nothing either: see step 4.

   It waits for a fight, if one of these is true:

   | In the action | Why |
   |---|---|
   | `duration: combat` in `apply` | It lasts for a fight, and there is none |
   | It is a stance with `uses`, such as a song | It is paid for round by round |

2. Whom it can reach follows from `target`:

   | `target.kind` | On the road |
   |---|---|
   | `self` | Done at once |
   | `burst` without a `range` | Done at once, for everybody of the party within `size` |
   | `creature`, `creatures` | Waits for a click on a figure or a portrait. A touch reaches 30 feet, because people come close if they are wanted |

   While it waits, the controller chooses and nobody walks: the left stick goes to the closest one it can be meant for, LT and RT to the next hero, LB and RB to the next figure. A does it, B puts it away.

3. In code, ask `kit` what somebody can do and why not, `deedAim` whom it can be meant for, and let `doDeed` do it. All three return plain data and change nothing:

   <!-- from: packages/crpg/test/deeds.test.ts -->
   ```ts
   const done = doDeed(world, deps, 'dagna', cure, ['brana'])
   ```

4. A spell that harms can open a fight. `doStrike` says what comes of it:

   | It strikes | What happens |
   |---|---|
   | Somebody who is not of the party | `against` names them. The caller begins the fight with `beginFight`, and the spell is cast there by the usual command. Nothing is used up before |
   | Nobody, or only the party | It is done at once. What it leaves on the ground stays there. Enemies who hear it come and look |

   What is aimed at strangers and means no harm, such as calming a wolf, gets the tag `peaceful` in its action. It begins no fight and startles nobody, also if it fails.

   <!-- from: packages/crpg/test/strike.test.ts -->
   ```ts
   const at = (name: string, aim: object) => doStrike(world, deps, 'iselin', scroll(name), read(name, aim))
   expect(at('magic-missile', { targets: [ids['orc']] })).toEqual({ ok: true, against: [ids['orc']] })
   ```

   If they have noticed nothing, the caster goes `first`: the spell goes off before anybody can do anything. Otherwise everybody rolls for initiative, and the spell stays in hand until it is the caster's turn. A spell that takes a whole round, such as Sleep, does not fit into a round of surprise, and is ready after it.

   A blow is chosen and aimed the same way, as the opening move: every attack, charge, trip, disarm, bull rush, a full attack, and every action that harms with `range: weapon`, such as Destructive Smite. `isBlow` in `packages/crpg/src/kit.ts` sees that, nothing has to be entered. A skill can only be chosen for an enemy whom it reaches from there, so that no fight begins with a refusal. `Reach` in `apps/studio/src/story/strike.ts` tries it on a board of its own: with the one action of a surprise if they know nothing, otherwise with a whole turn. In the bar a skill that reaches nobody is dim and says why. Only the plain attack begins a fight from any distance:

   | When | What happens |
   |---|---|
   | They have noticed nothing, and one action is enough | It falls at once. A charge goes as far as the speed |
   | It takes a whole turn, such as a full attack | It is ready on the first turn after the surprise |
   | A skill does not reach them, such as a charge further than the speed | It is dim in the bar. A click on them says why, and no fight begins |
   | The plain attack does not reach them | The card says so before the click. In the fight the player decides anew |
   | They are on their guard, and somebody is faster | A skill is ready on the hero's turn. A plain attack is decided anew |
   | It would never work on them, such as disarming a wolf | No fight begins, and the reason stands there |

5. How long an effect lasts needs nothing: the clock of the world counts on, also between fights. Round by round, a standard or a move action costs half of the way somebody could walk, a full round all of it.

   Whatever helps and lasts can also be cast on everybody with one press: [let-the-party-prepare.md](let-the-party-prepare.md).

6. A potion, a scroll or a wand is used out of the bag as well, with the press that puts other things on. It needs nothing in the item but `use`: whatever goes on no slot is there to be used, and the button says **Drink it** or **Use it**. On the road the bag stays open for the next one, unless the thing has to be aimed. In a fight it closes. `useThing` in `apps/studio/src/game/desk.ts` does it, for whichever hero is named.

## Check

```sh
npx vitest run packages/rules-data/test/road.test.ts packages/crpg/test/deeds.test.ts packages/crpg/test/strike.test.ts apps/studio/test/strike.test.ts
pnpm dev     # open night-at-the-well, press Play, choose the cleric, press X, go to the healing spell, Enter, click on somebody
```

- The symbol is bright while walking around, and the card above it has no "Not now".
- Escape puts it away, and nothing is used up.
- With a controller: `pnpm hands "for whom"`, after a build of the Studio.
- With the wizard and a Fireball: the circle lies on the ground, the text beside it names who is caught, and says whether they have noticed something.

## Pitfalls

- A blow is not a strike of `doStrike`: it has no action to work out on the road. `Tale` begins the fight and hands the skill over with `what`, and `Commander.strike` does it there.
- Never offer somebody who is no enemy as a target. They can be meant all the same, with a warning, and it is an attack on them.
- Outside a fight nobody stands on squares. `momentOf` puts everybody on the closest free one for as long as somebody aims. Never keep it.
- What lies on the ground, such as a web, does nothing to anybody until a fight begins there.
- Tactics, such as total defense or withdrawing, are never of use on the road.
- Healing that also harms the undead has `damage` and counts as harmful. Make two actions of it, as the cleric's channeling does.
- Attacks of opportunity and concentration do not exist without a fight. Don't test for them.
