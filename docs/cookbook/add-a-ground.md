# Add a ground

Use this for what lies on the floor or hangs in the air: acid, tar, holy water, a cloud of spores, a floor that gets hotter with every round. Also to let a spell or an ability pour something out, and to let one ground turn into another.

A ground is content. The rules keep where it lies, tell it who comes and goes, let spells touch it, let it burn, spread and end, and save its memory. You say what it does.

## Files

| File | What you do there |
|---|---|
| `content/grounds/<name>.yaml` | The ground. `pnpm new ground "Name"` writes one |
| `content/spells/<name>.yaml` or any other action | `pours: ground.<name>` puts it down |
| `scenes/<name>.yaml` | `ground:` for what lies there from the beginning |
| `scripts/<name>.ts` | Only if no [handler](../authoring/reference.md#handlers-for-moments) does what you want |

## Steps

1. Is there one already that is nearly right? `like` takes over everything you do not say. This is all of burning oil:

   <!-- from: packages/rules-data/content/grounds/burning-oil.yaml -->
   ```yaml
   like: ground.fire
   name: Burning Oil
   text: Two rounds of small, stubborn flames.
   lasts: 2
   on:
     ground.felt: { handler: harm-bearer, params: { dice: 1d3, type: fire } }
   ```

   `null` takes something away: `touched: { fire: null }`. Then the ground does not answer to fire any more, and burning ground poured onto it simply takes its place. If it is to lie there unmoved instead, say `touched: { fire: { becomes: null } }`: it answers, and nothing changes. To change one of the engine: [change-what-the-engine-brings.md](change-what-the-engine-brings.md).

2. Write your own.

   <!-- from: packages/rules-data/content/grounds/water.yaml -->
   ```yaml
   touches: water
   touched:
     fire: { becomes: ground.steam }
     cold: { becomes: ground.ice }
     electricity: { runs: true, hurts: half }
   ```

   | Field | What it says |
   |---|---|
   | `in` | `floor` or `air`. A square has one of each. Whoever has the rule `flies` feels only the air |
   | `lasts`, `then` | How many rounds, and what is there afterwards. Without `lasts` it stays. In its last round it counts as harmful as what comes next: [announce-a-blow.md](announce-a-blow.md) |
   | `difficult`, `free` | Every step costs double, or nothing |
   | `touched` | What becomes of it, by what touches it: every kind of damage, and every word that some ground has under `touches`. `becomes`: another ground or `nothing`. `runs`: all of it that hangs together. `hurts`: whoever stands on it, dice or `half` of what touched it |
   | `touches` | With what it touches others itself |
   | `spreads` | Once a round it touches what lies beside it, if that would go on burning |
   | `gives` | A feature for whoever stands there, for as long as they do: armor class, miss chance, anything a feature can |
   | `on` | Listeners, as in a feature. The bearer is whoever stands there |
   | `avoid` | Rarely needed: the engine finds out by itself for whom it is bad. `true`: everybody goes around it, such as ground with a price that is no wound. `false`: nobody does |
   | `deep` | It is a pit: who comes over it falls in. [dig-a-pit.md](dig-a-pit.md) |
   | `look` | How it looks: [paint-the-ground.md](paint-the-ground.md) |
   | `state`, `each` | How its memory begins: its own, and the one it has of each |

3. Bring it into the world. An action pours it out. Without a duration it lasts as long as the ground says.

   <!-- from: packages/rules-data/content/spells/grease.yaml -->
   ```yaml
   target: { kind: burst, range: "25 + 5 * floor(caster.level / 2)", size: 5 }
   pours: { ground: ground.grease, duration: { minutes: caster.level } }
   ```

   Pouring is more than putting it there. If the new one `touches` with something the old one answers to, the old one answers: water on fire turns to steam. Otherwise the new one answers to the old: straw thrown on a fire burns.

   A scene can have some from the beginning. `at` is the middle and `size` how wide and deep, or `squares` names single ones. `stays` is for a fire that is fed from somewhere and never burns out.

   ```yaml
   # scenes/<name>.yaml
   ground:
     - { ground: ground.oil, at: [8, 5], size: [4, 3], round: true }
     - { ground: ground.fire, squares: ["12,4", "12,5"], stays: true }
   ```

4. Spells need nothing. Whatever does damage in an area touches the ground there with each of its kinds of damage, and whatever strikes one creature touches what it stands on.

5. Versions. Does your game bless, rust or enchant the ground? Write a version of each ground that can be, with a word of your own. The engine only compares the word.

   <!-- from: apps/studio/test/other-game/content/singing-cloud.yaml -->
   ```yaml
   like: ground.scalding-cloud
   variant: tuned
   name: Singing Cloud
   ```

   When a ground turns into something else, the same version of that comes, if there is one: frosted oil that burns becomes frosted fire. `ctx.ground.vary(squares, 'tuned')` in a script turns everything there that has such a version, and gives back which squares have changed. With `null` they are plain again.

6. No handler fits? Write a script. It works in a fight for everybody, companions and enemies alike.

   <!-- from: apps/studio/test/other-game/scripts/scald.ts -->
   ```ts
   export const scald = defineScript({
     name: 'scald', at: 'ground.felt', doc: 'Counts the rounds of each on this ground, and hurts from one of them on.',
     params: { from: { kind: 'number', doc: 'The first round that hurts.', default: 2 }, dice: { kind: 'text', doc: 'What it does.', default: '1d6' } },
     tells({ params, each }) {
       const left = params.from - 1 - Number(each['breaths'])
       return left > 0 ? `${left} more ${left === 1 ? 'breath' : 'breaths'} without harm` : null
     },
     run(ctx) {
       const memory = ctx.each()
       memory['breaths'] = Number(memory['breaths']) + 1
   ```

   Players and enemies see beforehand what it will do: your script runs on a copy, with dice that are fixed. You need nothing for that. `tells` is for what cannot be seen, such as what comes in three rounds. A few words, or `null`. They stand beside the pointer. It gets `params`, `who`, and the memories `each` and `state`, and changes nothing.

   | In a script | What it is |
   |---|---|
   | `ctx.self` | Whoever this happens to |
   | `ctx.each(who?)` | What this ground remembers of them. It goes along to the next piece of the same ground |
   | `ctx.instance.state` | What it remembers for all |
   | `ctx.ground` | `at`, `under`, `joined`, `lay`, `pour`, `touch`, `vary`, `clear`: look at the ground and change it, from any script |

   | Moment | When |
   |---|---|
   | `ground.felt` | Once a round for each: they come onto it, it comes under them, or their turn begins there. `how` says which |
   | `ground.left`, `ground.gone` | They step off it. It ends or changes under them |
   | `ground.touched` | Something touches it. `prevented` keeps it as it is |
   | `turn.started`, `round.started` | Every turn, every round, for whoever stands there |
   | `movement.entered-square` | Every step. `stops: true` ends the walk |
   | `damage.taking` | Somebody on it is about to be hurt. Change `amount` |

   Any other moment works too: `attack.hit`, `spell.cast`. The ground hears it when it happens to somebody who stands on it.

7. The book needs nothing. As soon as somebody in the party sees the ground, it is on the page **Grounds**, made from the definition: `text`, `lasts`, `difficult`, `gives`, and every line of `touched`. So say in `text` what only your script knows. Which ones they have met is `groundsMet` in the state. A game can [replace the page](replace-a-page.md).

## Check

```sh
pnpm check                                             # in a game
npx vitest run packages/rules/test/ground.test.ts packages/rules-data/test/ground.test.ts apps/studio/test/other-game.test.ts    # in the engine
```

Then fight in the Studio: pour it out, walk through it, throw a Fireball at it.

## Pitfalls

- `ground.felt` comes once a round, however many squares somebody crosses. Whoever crosses it and comes back is not hurt twice.
- Damage that a ground does has the tag `ground` and touches nothing. Without the tag your own damage would set fire to the ground it comes from.
- Nobody may have made it. `source` is `null` in the moments then. `ctx.self` is always there for `ground.felt`, `ground.left` and `ground.gone`; at `ground.touched` it is whoever touches it.
- `gives` may not take over anybody. Apply such a feature at `ground.felt`.
- The dry run rolls the dice more than once. A script has to do the same with the same dice: no clock, no `Math.random()`.
- Between fights a round has six seconds. Ground burns on after a fight, and heroes keep off what would hurt them: [keep-heroes-out-of-harm.md](keep-heroes-out-of-harm.md).
- Whatever holds or trips somebody outside of a fight lets go of them after one round.
- A game without a ground of the engine: `without: [ground.ice]`. Water that would have frozen has to be told: `change: ground.water` with `touched: { cold: null }`.
