# Writing content

Everything a player can have, do or meet is a small YAML file: in `packages/rules-data/content` if it is from the rulebook, otherwise in `content` of a game. The folder `content` of this repository belongs to its demo game. A game can also [change what the engine brings](../cookbook/change-what-the-engine-brings.md). Most ideas need nothing else. This page shows how, from a sword to a path that breaks the rules. Step-by-step recipes, made for agents: [the cookbook](../cookbook/README.md).

```sh
pnpm new weapon "Moon Sickle"      # writes a small valid file to start from; without arguments it lists all kinds
pnpm validate                      # says in sentences what is wrong and where
pnpm explain feature.power-attack  # what it is and who uses it; also for handlers: pnpm explain extra-damage
pnpm explain fighter:3 attack      # where a number comes from
```

[reference.md](reference.md) lists every stat, rule, moment and handler. The exact shape of each kind of file is in [`schema.ts`](../../packages/rules/src/schema.ts), with comments. The best examples are the existing files: find one that does something similar and copy it.

## The ladder

Take the first step that is enough.

1. **Only YAML** with modifiers, rules, actions, and the shared handlers from the reference.
2. **A script of your game** in its folder `scripts`: [recipe](../cookbook/add-a-rules-script.md). Everything that only one game wants stops here.
3. **A new handler** in `packages/rules-data/src/handlers`: a few lines of TypeScript for one special idea. Make it general enough that a second feature could use it.
4. **A new moment, stat or rule** in `packages/rules`: only if the engine never asks the question your idea wants to answer. The engine must never know the name of your content.

## Kinds

The first part of the id says what it is. One definition per file, the file is named like the id.

| Id | What | Look at |
|---|---|---|
| `feature.` | The building block: feats, class features, conditions, auras, what spells do to you, item properties. `kind` tells which. | `feats/power-attack`, `item-properties/flaming` |
| `action.` | Something you do on your turn, spells included | `spells/fireball`, `actions/power-attack` |
| `item.` | Weapons, armor, wondrous items, potions. With `each: spell` one for every spell, such as scrolls: [recipe](../cookbook/add-scrolls-and-wands.md) | `items/longsword`, `items/scroll` |
| `class.` and `path.` | A table of levels (or mythic tiers) with features and choices | `classes/rogue` |
| `archetype.` | Removes and adds features of a class or path | `archetypes/two-handed-fighter` |
| `ancestry.` | Species | `ancestries/dwarf` |
| `background.` | What a hero did before the game, with a small gift: [recipe](../cookbook/add-a-background.md) | `backgrounds/fisher` |
| `creature.` | Monsters: [recipe](../cookbook/add-a-monster.md), [bosses](../cookbook/build-a-boss.md) | `creatures/ghoul`, `creatures/hell-hound` |
| `kind.` and `trait.` | How creatures think in a fight, whom nobody leads: [recipe](../cookbook/say-how-enemies-think.md) | `kinds/goblin`, `traits/coward` |
| `leaning.` | A number between two ends that heroes move along, such as from evil to good: [recipe](../cookbook/add-a-leaning.md) | `leanings/good-and-evil` |
| `slot.`, `damage-type.`, `school.`, `coin.`, `mood.` | Lists that every game begins with: places for gear, kinds of damage, schools of magic, money, the light of scenes: [recipe](../cookbook/add-to-the-lists.md) | [`basics.ts`](../../packages/rules/src/basics.ts) |
| `hero.` and `hero-kind.` | Ready-made people for every level, and the ways to begin when the player makes one: [people](../cookbook/say-what-things-look-like.md), [ways to begin](../cookbook/let-the-player-make-a-hero.md) | `heroes/fighter`, `hero-kinds/rogue` |
| `term.` | Words of the rules that texts can explain: [recipe](../cookbook/explain-a-word.md) | `terms/flat-footed` |
| `skill.` | Skills. A game can drop, merge and replace them: [recipe](../cookbook/add-a-skill.md) | `skills/perception` |

`glyph` is the sign of a thing in the interface, `look` what it looks like. The rules never read them: [recipe](../cookbook/say-what-things-look-like.md).

## Features

```yaml
id: feature.moon-touched
name: Moon-Touched
text: +2 on Will saves, and once per rest a burst of courage.
kind: racial-trait
when: { wearing: [none, light] }                 # optional: the whole feature sleeps otherwise
modifiers:
  - { stat: save.will, value: 2, type: racial }  # same types don't stack, except untyped, dodge and circumstance
rules:
  - { rule: immune.sleep, set: true }
resources:
  courage: { max: 1 + mod.cha, per: rest }       # rest, combat or round; with "empty: true" it begins at 0 and the handler "gain" fills it
actions: [action.burst-of-courage]               # an action with "uses: courage"
state: { howls: 0 }                              # memory of this feature; it is saved with the game
on:
  creature.dropped: { as: by, handler: count, params: { key: howls } }
```

What a worn thing lends, such as a use of its own, one more Channel Energy or one more spell, belongs to the thing. Used up, it stays so until the next night, whoever puts it on. You write nothing for that.

**Values** are numbers or small sums: `level`, `bab`, `hp`, `mythic.tier`, `caster.level`, `spell.level`, `class.rogue` (levels in it), `path.x` (tiers), `mod.str`, `casting-mod.class.witch` (of the ability that class casts with, archetypes included), `score.str`, `state.howls`, `stat.ac`, `rule.opportunity-attacks`, `uses.courage` (what is left), `worn.large-shield` (worn things with this tag), `allies-beside` (friends on the squares right beside, in a fight), `ranks` (in the skill that is asked about), `base.will` (a save before ability and magic), with `+ - * /`, `floor`, `ceil`, `min`, `max`. Divisions are not rounded by themselves: write `floor(level / 2)`. `master.` in front of any of them asks the master of a companion: `master.stat.hp`.

`state.x` is private to its feature. `uses.x`, `stat.x` and `rule.x` can be read by every feature of the creature: that is how one feature builds on another.

**Conditions** (`when`): `tag`, `has`, `target-has`, `partner-has`, `target-is`, `is`, `wearing`, `using: this-item`, `at-least: [value, value]`, `terrain` (the [land](../cookbook/say-what-land-it-is.md) the scene is), `is-companion` (the bearer is one itself), `companion` (the bearer has a living one of this sort: [recipe](../cookbook/give-somebody-a-companion.md)), combined with `all`, `any`, `not`. `target-is` also knows `enemy`, `ally` and `$source`, whoever has put the feature on its bearer. `partner-has` is about whoever flanks the target with the bearer: [recipe](../cookbook/add-a-team-skill.md). A feature whose condition does not hold does not lend its `actions` either, so a belt that says `when: { at-least: [class.fighter, 1] }` is of no use to a wizard. All tags are in the reference; a critical hit is the tag `critical` at `damage.dealt`, or the moment `crit.confirmed`. The id of the weapon and its tags are there too. On saves: `spell`, `fear`, `poison`, `mind-affecting` and the descriptors of the spell.

**Roles** (`as`): each moment lists who takes part. `as: source` in `damage.dealt` means "when the bearer deals damage", `as: target` "when the bearer is hurt". Without `as` it is the first role in the reference, and `anyone` hears everything.

**Stances** are features switched on by a free action with `toggle: feature.x`. **Auras** lend another feature to those nearby (`aura`). **Item properties** need `using: this-item`, or they would also work for the other hand.

**Choices**: `feature.weapon-focus:item.longsword` is Weapon Focus for the longsword. Inside the feature the choice is `$choice`. Tag the feature `needs-weapon`, `needs-school` or `needs-skill`: then the pages where feats are chosen ask for one. What somebody has it for already stands there too, but cannot be chosen again. A feat that stands on another one for the same thing says `prerequisites: [{ feature: feature.weapon-focus, same: true }]`: then only those weapons are offered. `prerequisites` also ask who somebody is: `{ is: chaotic }`, `{ not: [evil, undead] }`, by type, subtype or alignment.

**Active only for a while**: whoever applies a feature says how long: `duration: { rounds: 3 }`, `{ minutes: caster.level }`, `combat`, `rest`, `concentration`, `permanent`.

## Actions and spells

```yaml
id: action.moonfire
name: Moonfire
text: A cone of cold light. The undead burn twice as brightly.
target: { kind: cone, size: 15 }
save: { type: ref, effect: half }
damage:
  - { dice: 1d4, times: "min(5, caster.level)", type: fire }
  - { dice: 1d4, times: "min(5, caster.level)", type: fire, only: [undead] }
apply: [{ feature: feature.blinded, duration: { rounds: 1 } }]
spell: { lists: { wizard: 1, cleric: 1 }, school: evocation, descriptors: [fire, light], resistance: true }
```

A spell is an action with `spell:`; putting a class into `lists` is all it takes to learn it. `range: touch` is the natural reach, `range: weapon` whatever the weapon in hand can hit. Whoever is too far away for it walks there first, if the turn has time for both, with a weapon as with a spell. Without `spell:` give `cost:` and, if there is a save, a `dc:`. `like: action.color-spray` takes everything from that one that you do not say anew, save for being a spell: for whoever can do magic without being a caster. `target: { self: false }` spares whoever does it. What is meant for oneself or for friends also works while nobody fights: [recipe](../cookbook/let-heroes-use-abilities-on-the-road.md). Everything runs in this order: attack, save, damage, healing, apply, zone, and at the end `handler:` for what the building blocks cannot say. The game tells the player how an action gets to somebody and what is rolled for it ("Ranged touch, Roll to hit"). It reads that from `target`, `attack`, `save` and `damage`. If a handler or the ground rolls, say it yourself: `roll: Will negates`.

## Grounds

What lies on the floor or hangs in the air over some squares is a `ground`: water, fire, a web. The file says who feels it, how long it lasts, and what becomes of it when fire, cold or water touches it. A spell or an ability brings it with `pours: ground.water`. How to write one: [recipe](../cookbook/add-a-ground.md).

## Traps

What goes off under somebody's feet, or when they open a chest or a door, is a `trap`. The file says how hard it is to notice and to disarm, whom it hits, and what happens at `trap.sprung`. A scene lays it under `traps:`. How to lay and to write one: [recipe](../cookbook/add-a-trap.md).

## Reactions

What somebody may do outside of their own turn is a `reaction`: the moment, who may, what it costs, and a handler that says what could be done and does it. Features give it with `reactions: [reaction.x]`. The player sets each one to never, ask or always. How to write or change one: [recipe](../cookbook/add-a-reaction.md). A feature that does something without asking uses `on:`.

**Order**: `band: early` or `normal` can still change what happens. Then others react. `late` and `final` are for what follows from it, and are left out if it came to nothing.

## Classes, paths, archetypes

The number in `table` is the level (or tier), and everything listed there is gained at it. A feature that grows does so by itself: Sneak Attack is one feature with `floor((class.rogue + 1) / 2)`. `choices` are picks by tag: `talent: { at: [2, 4], tag: rogue-talent }`. So a new talent only needs that tag. `skillPoints` is what a level gives before Intelligence; an ancestry can add `bonusSkills` and `bonusFeats`. A hero takes a path like a class: `classes: [{ id: class.fighter, level: 5 }, { id: path.moon, level: 2 }]`.

Archetypes fit together as long as they don't touch the same feature or choice. Step by step: [recipe](../cookbook/add-an-archetype.md).

What a feature can be chosen for (`feature.x:undead`) stands in its `asks`, and a line there can bring `features` of its own; `target-is: $choice` asks for it. `casting.behind` takes levels off the caster level. A stance whose action has `uses` costs rounds: it needs a fight, and ending it is free.

A new class is ready to play when there is a `hero-kind` for it, and a `hero` whom scenes can name. Ours are checked by a test, level 1 to 5. Step by step: [recipe](../cookbook/add-a-class.md).

## Handlers

```ts
defineHandler({
  name: 'steal-life', on: 'damage.dealt',
  doc: 'Heals the bearer by a part of the damage.',           // shown in the reference
  params: z.strictObject({ share: z.number().default(0.5) }), // checked by pnpm validate
  run(ctx, event) {
    ctx.heal(ctx.self, Math.floor(event.amount * ctx.params.share), ctx.self)
  },
})
```

Content uses it with `on: { damage.dealt: { as: source, handler: steal-life } }`.

- `ctx.self` is the bearer, `ctx.instance.state` the memory of the feature. After you change it, call `ctx.touch()`.
- Some moments only tell, others can be bent by changing the event: `roll.after` has `countsAs`, `damage.reducing` the parts. The types in [`moments.ts`](../../packages/rules/src/moments.ts) show which.
- At `damage.dealt` the damage counts already, but whoever it fells still stands. If you roll for them there, ask `ctx.aboutTo(target)` first: `'die'`, `'drop'` or null. A save against poison is for the living, a trip for those who stay up.
- Dice only through `ctx.roll()` and `ctx.d20()`, questions only through `ctx.ask()` and `ctx.askYesNo()`; "do you want to react" is a reaction, see above. **When a question comes up, the command runs again from the start with the answer.** So never keep anything outside the state, and never use `Math.random()` or the clock.
- `ctx.damage`, `ctx.heal`, `ctx.applyFeature`, `ctx.removeFeature`, `ctx.kill`, `ctx.stat`, `ctx.skillCheck`, `ctx.rule`, `ctx.distance`, `ctx.note` (a line in the log) are all on [`World`](../../packages/rules/src/world.ts).
- An action handler that cannot go ahead calls `ctx.refuse('why not')`: the whole command is called off, and nothing is spent.
- After adding or changing a handler run `pnpm reference`.

How to do the really odd things (change sides, remove other paths, two spellbooks, turn ones into twenties): [the stress test](../stress-test.md).

## Test it

```ts
import { Table } from '@fukuro/rules/testing'
const t = new Table(loadRules())
const a = t.hero(hero('fighter', 3)), b = t.monster('creature.orc')
t.fight({ [a]: [2, 2], [b]: [3, 2] }).turnOf(a)
t.dice(15, 4, 5).do({ type: 'attack', actor: a, target: b })  // the next dice; a question gets the answers that follow the command
expect(t.happened('damage')[0]?.amount).toBe(16)
```

[`content.test.ts`](../../packages/rules-data/test/content.test.ts) has an example for almost every kind of thing. `pnpm sim --heroes fighter:3 --monsters "orc*2" --seed 7` tells a whole fight, `--heroes fighter:5+path.moon:2` adds a path. How many of each creature a party can take: [balance.md](balance.md), measured with `pnpm balance`.

## House rules for content

- Only open game content. New sources go into Section 15 of [`OGL.txt`](../../packages/rules-data/OGL.txt). No names of worlds, gods or people that belong to someone.
- `text` is one or two short sentences for players, in our own words. A little dry humor is welcome.
- If the rulebook is unclear or we do it differently, add a line to [the rulings](../rulings/README.md).
