# Round 1: the playable fight

*Status: approved by Chris on 2026-12-24. Written the same day from the kickoff brief.*

## 1. What we are building and why

**Fukuro** is a browser CRPG engine by Tidesson Communications: a headless rules engine, a graphics engine and a CRPG logic layer as three reusable libraries, plus **Studio**, one app that is both editor and sandbox.

At the end of this round **Chris plays a fight himself**: he clicks heroes and monsters into a scene, gives equipment to both sides, presses Play, and fights it out turn by turn.

Two reasons shape every decision below:

1. **An AI must find it easy to invent new classes, mythic paths and items.** This is the rules engine's top priority (decided by Chris). Where convenience for that author conflicts with anything except correctness, the author wins.
2. The engine outlives this round. The next game before *Seraphfall II* is a CRPG, and `render` should be usable for *Seraphfall II* itself.

The rules are the **first-edition d20 rules published as Open Game Content**, as found in the official reference at aonprd.com (the kickoff notes name them). This is not plain 3.5: where the two differ, the first edition counts.

### Goals

- A fight in the sandbox that is fun to click through and correct by the rules.
- A hook system proven by a hard stress test *before* content is piled on top of it.
- Every state saveable and loadable at any moment, including in the middle of an attack.
- Everything below the app runs and is tested without a browser.

### Not in this round

Dialogue and quests, real enemy AI, navigation across floors and rooms (Chris works these out separately first) · real-time exploration · level-up screens · global illumination and generated art assets · particles, audio, reverb workshop · chunk streaming · editor MCP server · gamepad, localization · packaged installers · our own mythic paths.

### This would be a failure even if it works

- Adding an unusual item needs a change in the engine core.
- A wrong result that nobody can explain: every number must be able to say where it came from.
- `render` imports something from `rules`, "just this once".
- A save that loads but continues differently.

## 2. Decisions

| # | Decision | By | Why |
|---|---|---|---|
| 1 | Turn-based combat only, 1 round = 6 s | Chris | Kickoff |
| 2 | Monorepo with `rules`, `render`, `crpg`, `rules-data`, `studio` | Chris | Reuse, headless testing |
| 3 | MPL 2.0 for engine and app code, OGL 1.0a for the rules data in its own package | Chris | Engine changes stay open, games may be closed |
| 4 | Anything derived from another studio's game stays in a private repository | Chris | It is that studio's design |
| 5 | Data plus named TypeScript handlers, no home-made scripting language | Chris | Kickoff |
| 6 | Injected, seeded dice; optional karmic dice | Chris | Reproducible tests |
| 7 | Versioned saves with migrations | Chris | Data may evolve without losing saves |
| 8 | **Fighter, Rogue, Cleric, Wizard** first; **archetypes** are designed in from the start | Chris | The later goal is the full breadth, where every class has specialisations that swap its features, such as a sorcerer with two bloodlines or a witch of the winter |
| 9 | Monsters run a **very simple AI**, with a per-creature switch to control them by hand | Chris | The real AI is planned separately |
| 10 | **A party of any size** from the start, with pets and summoned creatures, and later temporary members | Chris | |
| 11 | **Placeholder models**: colored polygons with shaders, rotatable camera, real assets later | Chris | The fight has to be fun first |
| 12 | Combat movement on a **5-foot grid**; exploration stays free | Chris | Free positioning is a "vanity feature"; he wants the board-game feel. Exact by the rules, unambiguous, testable |
| 13 | **Partial squares** at slanted or round walls: a square with less than half its area free cannot be entered | Chris's idea | Keeps level building free |
| 14 | At the start of a fight the figures **walk to their squares** | Chris | |

**About 12:** rules never calculate with squares themselves. They ask one module, `space`, for distance, adjacency, reach, areas, cover and reachable places. That keeps free movement possible later, at the price of writing a second `space`; positions in old saves would need a migration.

**Areas** follow the rulebook's counting from a grid intersection (every second diagonal counts double), so a burst with a 20-foot radius covers 44 squares. Chris's fallback, "at least half covered", would give 52. The rule sits in one function.

Everything else in this document is a proposal by Claude, with its reason next to it. Approving the document approves those.

## 3. The approach for the rules core

The core question is how content can bend the rules while the state stays plain, saveable data.

| Approach | Good | Bad |
|---|---|---|
| **Everything as data** (effects, triggers and conditions in YAML) | Trivially saveable and validated | Every exotic ability grows the format, until it is a bad programming language |
| **Object model** (classes with overridden methods) | Familiar | Hidden state, order-dependent overrides, painful to save |
| **Feature data + named handlers on a pure core** *(chosen)* | Common things are a few lines of data, rare things are ordinary TypeScript, state stays plain JSON | Handlers must follow rules, which tests have to enforce |

### 3.1 One pure function

```ts
execute(state, command, content): Result
answer(state, choice, content): Result      // continues an open question

type Result =
  | { status: 'done';     state: GameState; events: GameEvent[] }
  | { status: 'question'; state: GameState; question: Question; preview: GameState; events: GameEvent[] }
  | { status: 'rejected'; reason: Rejection }
```

- `state` is never changed; a new one comes back. Same inputs, same output, always.
- With a question, `state` is the unchanged original plus the open command and the answers so far (`pending`).
- `preview` is the state at the moment of the question, for drawing only: a hero interrupted after four squares stands on the fourth. It is never saved or built upon.
- `events` always holds the whole command from its start, numbered. The app plays only the numbers it has not shown yet.
- `events` are the full story of what happened, in order. The combat log, the animations and later sound all come from them; nobody else derives what happened.
- Calculating and listing run content in a **read-only mode**: no dice, no questions, no changes. The shown chance to hit covers modifiers and known rule changes; if an ability may still intervene after the roll, the tooltip says so instead of pretending to be exact.
- `legalCommands(state, actorId, content)` says what is possible, with a reason for everything that isn't. The action bar and the AI use it, so neither can cheat or guess.

### 3.2 Decisions in the middle of an action

"Take the attack of opportunity?", "Use the reroll?" interrupt an action halfway. Saving a half-executed function is not possible in JavaScript, so we don't:

**A handler asks with `ctx.ask(question)`. If no answer exists yet, execution stops and the question comes back. When the answer arrives, the command is executed again from its original state with the answers so far.** Because the core is pure and seeded, the second run is identical up to that point.

- A save in the middle of an attack is `state + command + answers`: plain data.
- Handler code reads top to bottom, without callbacks or generators. That matters for priority 1.
- Every question names **who decides**. The app asks the player or the AI, whichever controls that creature.
- **A full attack is one command per attack**, with the progress in the turn budget. So you may pick each target after seeing the last result, or stop after the first attack and move, as the rules allow.
- Cost: a command may run a few times. It takes well under a millisecond's worth of rules; we measure it in the simulator.
- Rolls that were already visible to the player stay the same, because the dice state is part of the original state.
- **After a content update** the replay could differ. A save therefore carries a fingerprint of its content. If it no longer matches, an open question is dropped, the game continues from before that command, and the player is told so. Saves without an open question are unaffected.

### 3.3 Few kinds of things

| Definition | What it is |
|---|---|
| `feature` | **Everything that sticks to a creature**: feat, class feature, racial trait, item property, condition, spell effect, mythic ability |
| `action` | Everything a creature can *do*: attack, trip, channel energy, and every spell (an action with a `spell` block) |
| `item` | Weapon, armor, shield, gear; carries features |
| `progression` | A **class** or a **mythic path**: a table of levels or tiers with features, choices, casting |
| `archetype` | A change to a progression: which features it removes, replaces or adds, which choices it widens ("pick two bloodlines"), how it changes the spellbook. Several can be combined if they don't touch the same feature; the validator checks that |
| `ancestry` | Species: size, speed, ability changes, features |
| `creature` | A monster's stat block; also usable as a template |

Seven kinds, and `feature` does most of the work. "Shaken", "Power Attack", "flaming" and a mythic aura are the same kind of thing:

```yaml
id: feature.shaken
name: Shaken
kind: condition
modifiers:
  - { stat: attack, value: -2 }
  - { stat: save.all, value: -2 }
  - { stat: skill.all, value: -2 }
```

```yaml
id: feature.gravebloom-blade
name: Gravebloom
kind: item-property
text: Each kill makes the blade hungrier. +2 damage per kill, up to +6, until its bearer rests.
state: { kills: 0 }
modifiers:
  - { stat: damage.weapon, type: untyped, value: "min(state.kills * 2, 6)", when: { using: this-item } }
on:
  creature.dropped: { as: by, handler: count-kill, when: { using: this-item } }
  rest: { handler: reset-state }
```

A feature can have: `modifiers`, `rules` (see 3.5), `actions` it grants, `features` it grants, `resources` (uses per day or per round), `state` (its own data that can grow), `on` (handlers for hooks), `prerequisites`, `stacking`, and `aura`: a radius or a filter (allies, undead, linked creatures) for which modifiers, rules and features also hold for others.

**An active feature is an instance** with a bearer, which is a creature, an item or a zone:

`{ id, feature, bearer, source, ends, state }`

- `ends` lists what finishes it: a number of rounds counted on the *caster's* turn, a clock time (diseases take days), end of combat, end of concentration, being used up, or never.
- `state` lives with the bearer. The blade above keeps its kills when it is dropped or handed over, and `rest` reaches everything the resting creature carries.

### 3.4 Where data ends and code begins

- **Values** are numbers or small arithmetic: `+ - * /`, `floor`, `min`, `max`, and named values such as `level`, `class.fighter`, `mythic.tier`, `mod.str`, `state.kills`. No conditions, no loops, no assignment.
- **`when`** picks from a fixed list of conditions, combined with `all`, `any`, `not`.
- **Anything beyond that is a handler.** We do not extend the expression language to avoid writing one. A handler name is reusable and takes parameters, so common ones become vocabulary (`deal-damage`, `apply-feature`, `count-kill`).

A handler:

```ts
export const countKill = handler('creature.dropped', (ctx, event, params) => {
  ctx.instance.state.kills += 1
  ctx.log('hungers', { kills: ctx.instance.state.kills })
})
```

Handlers may only touch the world through `ctx`: read state, roll dice, ask, emit effects. No imports of the dice, no clock, no module-level variables. Lint catches the obvious cases, and the replay test (section 9) catches the rest.

### 3.5 Hooks

Three kinds, all present from the start:

1. **Stats.** Every number is asked for by name (`attack`, `ac`, `save.will`, `damage.weapon`, `crit.range`, `speed`, …). Features change it with typed modifiers. The stacking rules live in one place. The answer always includes its breakdown: `AC 18 = 10 + 5 chain shirt… `.
2. **Rules.** The rules themselves are named values with a default, and a feature may change them: `rule.natural-one-misses`, `rule.opportunity-attacks-per-round`, `rule.max-iterative-attacks`, `rule.stance-slots.<group>`, `rule.crit-needs-confirmation`, `rule.feature-available.<id>`. This is how a rule changes another rule without knowing the code behind it.
3. **Moments.** Named points in the flow where handlers run and may change what is about to happen:

| Area | Moments |
|---|---|
| Dice | `roll.before`, `roll.after` (replace, reroll, count as) |
| Attack | `attacks.assembling` (number and kind of attacks in a full attack), `attacks.finished` ("both claws hit"), `attack.declared`, `attack.hit`, `attack.missed`, `crit.threatened`, `crit.confirmed` |
| Damage | `damage.building`, `damage.reducing`, `damage.dealt`, `healing.applying`, `ability-damage.applying` |
| Checks | `maneuver.before`, `maneuver.after`, `concentration.before`, `concentration.after` |
| Saves | `save.before`, `save.after` |
| Life | `creature.dropping`, `creature.dying` (both may prevent it), `creature.dropped`, `creature.died`, `corpse.used` |
| Time | `combat.started`, `round.started`, `turn.started`, `turn.ended`, `combat.ended`, `rest` |
| Movement | `movement.leaving-square`, `movement.entered-square` |
| Magic | `spell.declared`, `spell.resisted`, `spell.cast` |
| Features | `feature.applying` (immunity lives here), `feature.applied`, `feature.expired` |
| Actions | `actions.listing` (add or remove options), `action.paying` (change the cost), `resource.spending` |
| Building | `spellbooks.assembling` (add, merge, replace, remove), `progression.assembling` (archetypes), `choices.listing` (available options, prerequisites) |

**Every moment names its roles** (`attack.hit` has an attacker and a target). A feature says which role its bearer plays with `as`; without it, the first role counts, and `as: anyone` hears everything.

**Order is fixed and visible:** priority band (`early`, `normal`, `late`, `final`), then creature id, then instance id. A chain of hooks deeper than 32 stops with an error that prints the chain, so "my reflect reflects your reflect" is a readable message and not a frozen tab.

The list is a starting point. The stress test in milestone 3 decides what it looks like in the end, and it is then written down as the 1.0 contract candidate.

### 3.6 State

```
GameState
  formatVersion, contentFingerprint
  dice          algorithm name + its state
  clock         rounds elapsed; rest advances it by 8 hours
  party         members (active, reserve, temporary), no size limit
  creatures     id → abilities, progressions with levels, tiers, archetypes and choices,
                hit points, equipment, spellbooks, resources, side, controller,
                link (belongs to whom, as pet, summon or minion; until when)
  items         id → base item, enhancement, properties
                and where it is: carried, worn, or on the ground
  instances     id → active features on creatures, items and zones (3.3)
  zones         id → area on the map: web, spiritual weapon, …
  encounter     null | { map, positions, initiative, round, surprise,
                per creature: turn budget, attacks of opportunity used,
                has acted, prepared (readied or delayed) action }
  pending       null | { command, answers }
```

- Plain JSON: no functions, classes, Dates or Maps. Content is referenced by id, handlers by name.
- Positions carry an `elevation` from day one, although round 1 is flat. Floors above each other are a declared goal and would otherwise need a migration.
- A readied action is a stored command with a trigger. When the trigger happens, it runs inside the current command, like an attack of opportunity.
- What a creature does not see is not in its `legalCommands`; attacking a suspected square is a command of its own.
- Derived numbers (AC, attack) are never stored.
- **Save file** = `{ format: 'fukuro-save', version, contentFingerprint, savedAt, state }`. A chain of migrations lifts old versions one step at a time. A save that references unknown content is refused with a list of what is missing.

### 3.7 Dice

One interface, two implementations: `seeded` (a small, well-known generator whose state is four numbers) and `karmic` (seeded too, remembers recent d20 results and softens bad streaks; off by default). Tests also get `scripted` dice: "the next rolls are 20, 14, 6". Every roll says what it is for, so the log can show it.

## 4. Rules scope of this round

**Characters:** levels 1 to 5, Fighter, Rogue, Cleric, Wizard; human, dwarf, elf, halfling. No multiclassing in the interface; the data model allows it. One real fighter archetype and one absurd test archetype prove decision 8; the double-bloodline sorcerer and the winter witch are rebuilt roughly in the stress test.

**Party:** any number of heroes. A pet (a wolf, say) and summoned creatures belong to someone, share the side and can be controlled by the player; summons disappear when their time is up.

**Combat:** initiative, surprise round, flat-footed · standard, move, swift, immediate, full-round and free actions, 5-foot step · melee, ranged, thrown, reach, two-weapon and iterative attacks · criticals · attacks of opportunity · flanking, cover, concealment, firing into melee · charge, fighting defensively, total defense, withdraw, delay, ready (against a small list of triggers) · trip and disarm · damage types, damage reduction, resistances, immunities, regeneration · concentration and casting defensively, spell resistance, areas (burst, cone, line), durations · conditions · ability damage, negative levels, disease, poison · dying, stabilizing, death.

**Left out for now, each noted in the rulings log:** grapple and the other maneuvers, mounted combat, flying, counterspelling, crafting, skills outside combat (those needed in combat are in).

**Feats (about 20):** Power Attack, Cleave, Weapon Focus, Weapon Specialization, Dodge, Mobility, Combat Reflexes, Point-Blank Shot, Precise Shot, Rapid Shot, Deadly Aim, Two-Weapon Fighting, Weapon Finesse, Improved Initiative, Toughness, Iron Will, Great Fortitude, Lightning Reflexes, Improved Trip, Spell Focus, Combat Casting, Selective Channeling.

**Spells (about 30, level 0 to 3)**, chosen so that each stands for a mechanic: Ray of Frost, Daze, Stabilize · Magic Missile, Mage Armor, Shield, Burning Hands, Sleep, Color Spray, Enlarge Person, Bless, Bane, Divine Favor, Summon Monster I, Shield of Faith, Command, Cure Light Wounds · Scorching Ray, Mirror Image, Invisibility, Bull's Strength, Web, Hold Person, Spiritual Weapon, Cure Moderate Wounds · Fireball, Lightning Bolt, Haste, Slow, Dispel Magic, Prayer, Searing Light, Cure Serious Wounds.

**Monsters (10):** goblin, orc (fights on below 0), wolf (trips), skeleton and zombie (damage reduction, undead traits), giant spider (poison), ghoul (paralysis, disease), ogre (large, reach), shadow (incorporeal, Strength damage; hovers at ground level until flying exists), troll (regeneration, rend).

**Equipment:** the common weapons and armors, shields, enhancement +1 to +5, eight properties (flaming, frost, shock, keen, bane, holy, ghost touch, vicious), a handful of potions and wondrous items. Monsters use the same slots as heroes; a natural-weapon monster can still wear armor or a ring.

**Rulings log:** `docs/rulings/`, one short note per ambiguous rule we had to settle, each linked to its test.

## 5. The packages

```
fukuro/
  packages/
    rules/        pure rules engine                       MPL 2.0
    rules-data/   YAML content + OGL text                 OGL 1.0a (its .ts handlers: MPL 2.0)
    render/       three.js graphics, knows no rules       MPL 2.0
    crpg/         party, encounters, simple AI, saves     MPL 2.0
  apps/
    studio/       editor + sandbox, Electron shell        MPL 2.0
  assets/base/    base asset catalog
  scenes/         one YAML file per scene
  docs/           specs, rulings, authoring guide
```

Allowed imports: `rules-data → rules`, `crpg → rules`, `studio → everything`. `rules` and `render` import nothing from the repository. A CI check enforces this.

**`rules`** also owns the `space` module (distance, reach, cover, lines of effect, areas) and finding the reachable squares on *one* floor, because attacks of opportunity depend on it. Navigation across rooms and stairs is a different problem and stays out.

**`rules-data`**: YAML files, one per definition, human-readable as the OGL demands. A build step validates them and bundles them to JSON. Only open content from the official rules reference, no third-party material. The license text and its Section 15 are included, and Studio shows them in the compendium. We never use the publisher's trademarks, also not as "compatible with".

**`crpg`** is thin in this round: the party (any size, reserve, temporary members), building an encounter from a scene, the simple AI, resting to recover, and the save container. The AI is two functions, `chooseCommand(state, creatureId)` and `answer(question)`, and uses only `legalCommands`: attack the nearest reachable enemy, otherwise approach, prefer ranged attacks at a distance. It can be replaced later without touching anything else.

**`render`** takes a **view model** and draws it:

- `setScene(sceneView)`, `setActors(actorViews)`, `setOverlays(...)` (reachable squares, path, area, target rings), `play(cues): Promise` for animations (move, strike, hit, fall, projectile, flash, floating text), and `on('hover' | 'click', …)` with the thing or square under the pointer.
- three.js r188 with its `WebGPURenderer`. The renderer includes a WebGL 2 fallback, which we keep working, so the game also runs where WebGPU is missing.
- Freely rotatable isometric camera (rotate, pan, zoom, focus on the acting creature), shadows, ambient occlusion, tone mapping, warm lamps against cool ambient light.
- Walls between camera and creatures fade out: the smallest version of the later cutaway system.
- **Global illumination is not in this round, and nothing blocks it:** all geometry is real 3D, materials are physically based, lights are proper lights. three.js ships nodes for screen-space global illumination and reflections; a side-by-side comparison for Chris is the natural first task of the graphics round.

**Base assets** are generated by code behind a **catalog**: 4 walls, 2 doors, 3 floors, trees, lamps, 3 chairs, and simple figures with readable silhouettes (humanoid, beast, large humanoid, spider). The figures show weapon, shield and size. A catalog entry says `procedural: …` today and `model: ….glb` tomorrow; scenes don't notice.

## 6. Studio

React, Tailwind, plain web code. English interface.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Fukuro Studio   scene: old-cellar ▾    [ Edit | Play ]    Save  Load  ⚙   │
├───────────────┬───────────────────────────────────────────┬───────────────┤
│ PALETTE       │                                           │ INSPECTOR     │
│ Heroes        │                                           │ Ogre          │
│ Monsters      │                                           │ Side: enemies │
│  ▸ Goblin     │            3D view with grid              │ Control: AI ▾ │
│  ▸ Ogre       │                                           │ HP 30  AC 17  │
│ Walls         │                                           │ Main hand  ▾  │
│ Floors        │                                           │ Armor      ▾  │
│ Props, lights │                                           │ [Design item] │
└───────────────┴───────────────────────────────────────────┴───────────────┘
In Play mode:
┌───────────────────────────────────────────────────────────────────────────┐
│ Round 2   ▶ Mira   Ogre   Tarn   Goblin 1   Goblin 2                       │
├──────────────────────────────────────────────────────────┬────────────────┤
│                                                          │ COMBAT LOG     │
│        reachable squares, path, attack-of-               │ Ogre attacks   │
│        opportunity warning on the path                   │ Mira: 14 + 8 = │
│                                                          │ 22 vs AC 18    │
│                                                          │ hit, 12 damage │
├──────────────────────────────────────────────────────────┴────────────────┤
│ Mira  HP 21/33   ● standard ● move ● swift   [Attack] [Channel] [Spells ▾]│
└───────────────────────────────────────────────────────────────────────────┘
```

**Edit mode**
- Pick from the palette, click into the scene. Move, rotate, delete, undo.
- Heroes: choose ancestry, class, level and a ready-made build; then change abilities, feats, prepared spells and equipment. The validator says at once what doesn't fit the rules, and lets you do it anyway: it is a sandbox.
- The inspector gives **equipment to every creature**, heroes and monsters alike.
- **Belongs to:** make any creature the pet of another.
- **Design item:** base item + enhancement + properties + name, saved to the scene.

**Play mode**
- Press Play: initiative is rolled and the fight starts. Per creature you can set "unaware" for a surprise round.
- Click a square to move, click an enemy to attack; the action bar holds the rest. Before confirming, the tooltip shows the chance to hit and its breakdown.
- Every number in the log unfolds into its parts.
- Every creature has a control switch: **AI** or **me**, also during the fight.
- Interruptions such as attacks of opportunity appear as a small question; "always" and "never" are selectable per creature.
- **Save and load at any time**, also in the middle of a question. "Restart fight" with the same or a new dice seed. "Rest" restores hit points and uses between fights.
- Karmic dice are a switch in the settings.
- Back to Edit restores the scene as it was before Play.

**Where scenes live:** in local development Studio writes the YAML files in `scenes/` through the development server, which accepts writes only from the local machine and only into that folder. Elsewhere they are kept in the browser and can be downloaded.

**How to run it:** `pnpm dev` in the browser, or `pnpm studio` in the Electron shell. In addition, each build that changes the game is published as a **Claude artifact** private to Chris, as with Seraphfall, so he can play it without checking anything out.

## 7. Making it easy for an AI to invent content

- `docs/authoring/`: one page per definition kind and one per hook. Each has a one-line purpose, the exact shape, **a complete example and its test**. The examples are real files that run in CI, so they cannot go stale.
- `pnpm validate` checks all content and answers in sentences: file, line, what is wrong, what is allowed, and the closest existing name for a typo.
- `pnpm new feature|item|class|…` creates a file with its test.
- `pnpm explain <id>` prints an ability in words, from the data, to compare with what was intended.
- `CLAUDE.md` in the repository says where to start.

**The acceptance test for priority 1:** a fresh Claude without any knowledge of this conversation gets only the repository and three prose descriptions: an odd weapon, a class, a small mythic path. It must deliver all three with passing tests **without changing `packages/rules`**. What it stumbles over gets fixed in the documentation or the hooks, and then a new one tries again.

## 8. The stress test

Goal: if the hooks survive the wildest existing mythic paths, they survive ours.

- **Public, in `rules`:** one absurd made-up mythic path that uses every hook at least once. A test fails if a hook has no user there, so each one is known to work. Whether a hook is *needed* is judged only by real content and the stress test.
- **Private, in a separate repository:** a far larger suite with its own unit tests and its own plan. It uses this repository from a checkout next to it.
- Nothing flows back except **changes to hooks**, described in general terms. No names, texts or numbers from there appear here, also not in commit messages.
- After the stress test comes the **condensing step**: which hooks does nobody use, which handlers repeat and should become data, which two things are really one. The result is written down in `docs/`.

## 9. How we know it works

| Test | What it proves |
|---|---|
| Unit tests, written before the code | Each rule, with the source reference in the name where it helps |
| Stacking properties with random input | Order of modifiers never matters |
| **Replay test** | Any recorded fight, executed again, gives the same log. Any handler with hidden state fails here |
| **Save anywhere** | In simulated fights, save after *every* command and at every question, load, continue: identical log |
| Old saves | A save from each earlier format version is kept as a file and still loads |
| Simulator | `pnpm sim goblins-vs-party --seed 7 --runs 1000`: full log for one, win rates and lengths for many. Hundreds of random fights without error or endless loop in CI |
| Import check | The dependency rules of section 5 |
| Studio in a real browser | Place, equip, play, save, load, finish a fight, with screenshots, on WebGPU (software) and on the WebGL 2 fallback |

What the cloud cannot judge: how it looks and feels on a real graphics card, and frame rate. That is Chris's part of the review.

**Done when** Chris, without help, places two heroes and an ogre, gives the ogre armor and a designed weapon, wins or loses the fight, loads a save from the middle of it, and can explain any number in the log by unfolding it.

## 10. Order of work

Each milestone is one pull request with green CI, tests first. Merging is Chris's. Later milestones build on the earlier branch and do not wait for a merge.

1. **Foundation**: workspace, CI, licenses, state, dice, features, stats and stacking, hooks, questions, saves with migration, the absurd path.
2. **The fight, headless**: grid, turn order, actions, attacks, damage, conditions, movement; two classes (one of them the wizard) and four monsters; **a thin slice of magic**: spellbook, a save, an area, a duration, dispelling; the simulator.
3. **Stress test** in the private repository, then condensing. *Before* the bulk of the content, because changing hooks later means changing all content.
4. **Content**: remaining classes, feats, spells, monsters, equipment; authoring guide; the fresh-Claude test.
5. **Graphics**: `render` with base assets and a demo scene.
6. **Studio**: edit, equip, play, save. **Here the fight is playable.**
7. **Finish**: playtesting findings, Electron shell, README.

## 11. Technology

TypeScript (strict), pnpm workspaces, Vite, Vitest, fast-check, Zod for schemas and types from one source, `yaml`, React with Tailwind, three.js, Electron, Playwright. Versions are pinned at the start of the build. `rules` has no runtime dependency except the schema library.

## 12. Risks

| Risk | Answer |
|---|---|
| The rules are bigger than they look | Scope list in section 4; anything beyond it goes to the rulings log as "later" |
| Handlers interact in ways nobody foresaw | Fixed order, depth limit, random fights in CI |
| Executing a command again for each question gets slow | Measured in the simulator from milestone 2 |
| WebGPU behaves differently on real hardware | WebGL 2 fallback, and an early look by Chris at milestone 5 |
| The hook list grows without end | The condensing step in milestone 3, where hooks that only the absurd path uses are removed |

## 13. Left to the builder

File layout inside packages, internal names, the exact dice algorithm, animation timing, colors and figure shapes, the wording of messages, ready-made hero builds, which wondrous items, and the order inside a milestone.
