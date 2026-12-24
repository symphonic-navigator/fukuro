# What the stress test taught us

Before writing much content, we rebuilt the strangest things we could think of on top of the engine: 16 mythic paths, two archetypes that reach deep into their class, and 16 odd magic items. The rule was: **nothing may need a line in `packages/rules` that mentions it.** Where something did not fit, the engine got a general tool. The material itself lives elsewhere; this page keeps the lessons.

## New general tools

| Tool | What it is for |
|---|---|
| Features bring natural attacks | `attacks:` on a feature: a transformation with claws, a blade of light |
| Rule `holds-weapons` | A transformed body fights with claws even though a sword is still "in hand" |
| Moment `feature.ending` | Fires before a feature goes, with the reason. It still hears it itself, so it can clean up |
| `forbidden` and `knows` on a spellbook | Spells a caster can never use; how many a spontaneous caster may know |
| `book` in `spell.declared` and `spell.cast` | Lets a feature pay for spells of one book in another way |
| `teleport()`, `hasImmediate()`, `takeImmediate()` | Jumps, and reactions in the turn of someone else |
| Cost `1-round` | Spells that work just before the caster's next turn and can be broken |

## New shared handlers

Written two or three times in different corners, so now they are part of `packages/rules-data`: `reroll`, `upkeep`, `set-roll`, `limit-tag`, `then-apply`, `book-spells`, `offer-action`. `count`, `reset-state` and `end-feature` work at every moment where something happens.

## How to do hard things

| Idea | How |
|---|---|
| A path that removes other paths, or keeps only parts of them | `progression.assembling`: edit the list of features |
| A second spellbook, a merged one, or none at all | `spellbooks.assembling`: edit the list of books |
| Slots for auras, songs or stances | Tag them and use the rule `stance-slots.<tag>` |
| Something that grows over the whole game | Keep a number in the `state` of the feature and use it as `state.<key>` in values |
| Powers that unlock with that number | `actions.listing` |
| Change sides for a while | Set `side` at `feature.applied`, set it back at `feature.ending` |
| Interrupt an attack after seeing the roll | `roll.after` with `ctx.askYesNo()` |
| Impossible dice ("ones are twenties") | `countsAs` in `roll.after` |
| Harm shared between two creatures | `damage.reducing`; tag the passed-on damage so that it does not come back |

## Seen once, not shared yet

Move and strike in one action, let an ally attack at once, survive a deadly blow for a use of a resource, unlock actions by a counter. If you need one of these a second time, make it a shared handler.

## Unused so far

No content uses these moments yet: `crit.threatened`, `healing.applying`, `ability-damage.applying`, `save.after`, `maneuver.before`, `maneuver.after`, `concentration.after`, `combat.started`, `round.started`, `rest`, `movement.leaving-square`, `spell.resisted`, `action.paying`, `resource.spending`. They stay, because a test fires each of them and they cost nothing while nobody listens. If they are still unused after the first full set of classes and monsters, they go.
