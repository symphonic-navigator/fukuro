# Story engine, round 1

*Status: approved by Chris on 2026-12-26, being built. Where the code taught us better, this document was corrected; the list is at the end. Written on 2026-12-26 from his brief, the approved product spec for quests and dialogues, and his answers of the same day.*

## 1. What we are building and why

A package `story`: the engine for quests and dialogues. It is headless, saveable, and knows no game and no rules. A tavern with an innkeeper proves that it works. The tavern is a test fixture, not game content.

Three reasons shape every decision below:

1. **Order never breaks the game** (Chris). Whatever the player does first, no quest gets stuck, contradicts itself or silently becomes impossible.
2. **Agents write almost everything** (Chris: "we do extremely much agentic"). Where convenience for that author conflicts with anything except correctness, the author wins.
3. **Later scenes reach back to earlier ones** (Chris). An idea in act 4 can ask about a beer ordered in act 1, without touching act 1.

### Goals

- All 13 points of the brief pass as automated tests (section 14).
- A second fixture with a different theme runs without a change to the engine.
- An agent that knows only the documentation adds a quest that passes the validator.
- Two values, the state of the story and the state of the world, hold everything. Both are plain JSON.

### Not in this round

Scene pool, nudges, leads and connections · relationships beyond plain variables · assistance and rerolls · symbols for story items, and letting go of those no longer needed · multiplayer · editor and any other interface · barks · story phases · time of day and dates · custom conditions and effects in code · contributions to quests. None of them may be blocked by what we build now; section 13 says what already prepares them.

### This would be a failure even if it works

- The engine contains a word such as beer, gold or persuasion.
- A quest hangs in a real game although the validator was content.
- An option is missing and nobody can say why.
- A save that loads but continues differently.

## 2. Decisions

| # | Decision | By | Why |
|---|---|---|---|
| 1 | Package `story` without a dependency on any other package here; `crpg` connects it to `rules` | Chris | Can be tested alone, and used in games with other rules |
| 2 | Dialogues, quests and states are **YAML** files, with a permanent ID per option | Chris | He writes little by hand, agents write the rest. It is also how the rules content works |
| 3 | A dialogue runs on a **working copy** of the whole game; the commit takes it over | Chris | Section 3.1 |
| 4 | The validator **plays through all ways**, deaths and every result of a roll included, and says honestly what was only a sample | Chris | Section 11 |
| 5 | **Hostile** is not a fate but a second axis | Chris, on Claude's proposal | Somebody can be hostile and unconscious at once |
| 6 | **Real heroes in this round:** `crpg` connects the story to `rules`, so a hero's own Diplomacy decides how the innkeeper reacts | Chris | We see early whether both fit together |

From the product spec, also decided by Chris and binding for this round:

- One state for the whole world; dialogues and quests own no private truth. Parameters first, hooks second. Whatever data can decide, a script should be able to decide too (in this round through the three hooks of section 9).
- Everything is recorded in an event log by itself. Conditions tell *chosen*, *offered but not chosen* and *never offered* apart.
- Checks on items look at everything the party carries, stores or wears. Items the story needs cannot be sold or lost. *Obtained* and *held* are two questions.
- Every change of the world is a transaction. A dialogue is one, unless the game director sets boundaries. Only the net result exists outside.
- Three settings for options that are not available, and one for showing reasons. The game director chooses who rolls.
- The world stands still during a dialogue.
- Objectives are about what was achieved, not how. What was done before counts. Done stays done, unless the objective says otherwise.
- Whether people can be killed is a project setting with an override per person. The death of somebody a quest needs ends the quest. Content closes only through a declared lock-out.
- Aggro of those nearby is built in. Everything else that violence causes is written by the author.
- The journal lists missed quests only if the player knew them; this can be changed per quest. A quest is normal, a surprise, or secret.
- Generating options and preflight never change anything. Contributions may do anything except to protected options. The higher priority wins.
- With *fixed* dice the same check gives the same result after loading; with *fresh* dice it does not.

The rest of this document is a proposal by Claude, with its reason next to it. Approving the document approves those.

## 3. Approaches

### 3.1 How a dialogue stays atomic

| Approach | Good | Bad |
|---|---|---|
| **Working copy** *(chosen)* | "Given and taken away again" never happened, without any extra code. Saving means saving the last commit. The dialogue sees its own changes, because it reads the copy | The world outside has to be an unchangeable value too. In `rules` it is |
| List of pending effects over the real state | Small steps, easy to log | Every question ("does she hold the key?") has to look at the state and at the list. That rebuilds inventory and rules a second time |
| Apply at once and undo on demand | Simple to begin with | Every effect needs an inverse, and other systems see half-finished states |

Databases know this as *shadow paging*, or copy-on-write: changes go to a copy, and the commit swaps a pointer.

### 3.2 How dialogues are written

| Approach | Good | Bad |
|---|---|---|
| **YAML graph** *(chosen)* | Checked against a schema, same tools as the rules, the later editor can read and write it | Wordier than prose |
| An existing dialogue language | Pleasant to type | Brings its own hidden state, and has no notion of "offered but not chosen" |
| TypeScript builders | Autocompletion | An editor cannot write it, and content becomes code |

### 3.3 How the validator finds quests that get stuck

| Approach | Good | Bad |
|---|---|---|
| **Play everything through** *(chosen)* | Tests what really happens, with the engine itself. Gives the shortest way into the trap | Grows quickly; needs a budget and an honest report |
| Reason about the conditions only | Fast | Blind to scripts and to order, and would be a second implementation of the engine |
| Random playthroughs only | Trivial | Finds the common ways, not the odd one |

## 4. The shape of the engine

```ts
const story = createStory({ content, host })      // content is checked, host is the world outside

type Game<W> = { story: StoryState; world: W }    // two plain values, always from the same commit

story.start(world, { seed }): Commit<W>
story.preflight(game, interaction): Verdict       // changes nothing; the interface may ask at any time
story.talk(game, { with, by? }): Step<W>          // preflight, then the entry of the dialogue; `with` is a character or a dialogue
story.why(talk): OptionTrace[]                    // for authors: what became of every option, and why
story.choose(talk, optionId, { roller? }): Step<W>
story.answer(talk, answer): Step<W>               // if the rules asked something during a roll
story.leave(talk): Step<W>
story.resume(game): Step<W> | null                // goes on with an open dialogue: after a fight, or after loading
story.report(game, { world, events, effects? }): Commit<W>   // something happened outside of a dialogue
story.next(game): { action: Staged | null; game }  // takes the next staged action from the queue; drops what no longer applies
story.mayDie(game, character): boolean            // false: they fall unconscious instead
story.mayLose(game, item): boolean                // false: it cannot be sold, dropped or destroyed
story.save(game): string
story.load(text): Loaded<W>

type Talk<W> = { base: Game<W>; draft: Game<W>; at; view: DialogueView; pending; … }   // view: speaker, voice, lines, options
type Step<W> =
  | { status: 'talking';  talk: Talk<W>; commit?: Commit<W> }   // commit: a boundary inside was passed
  | { status: 'question'; talk: Talk<W>; question: Question }
  | { status: 'paused';   commit: Commit<W> }                    // a fight or the like comes first: next, report, resume
  | { status: 'ended';    commit: Commit<W> }
  | { status: 'rejected'; reason: Explanation; because: string }
type Commit<W> = { game: Game<W>; events: StoryEvent[]; problems: Problem[] }
```

- Every function is pure: same input, same result, nothing is changed in place.
- `Talk` is plain JSON as well, but it is never saved. A save during a dialogue holds `talk.base`.
- A question in the middle of a roll works as in `rules`: the choice runs again from its start with the answers so far. This round has no rerolls, but `rules` can already ask.
- `problems` are defects of the content that the engine survived, such as a stopped loop. The game shows nothing; Studio and the tests do.

### 4.1 The host: everything from outside

One narrow interface. The story never looks into the world itself.

```ts
interface Host<W> {
  /** The words of this game as plain data: skills, facts, effects with their parameters, actions with
      their outcomes, kinds of interaction. The validator needs nothing else to read content. */
  vocabulary: Vocabulary
  fact(world: W, name: string, character: string): Value
  apply(world: W, effect: HostEffect): W                // effects the game adds: move the clock, let somebody join
  party(world: W): { main: string; present: string[]; reserve: string[] }
  here(world: W): string[]                              // who is on the spot, party or not
  setFate(world: W, character: string, fate: Fate): W   // the world follows the story
  setHostile(world: W, character: string, hostile: boolean): W
  holdings(world: W): { item: string; count: number; where: 'carried' | 'stored' | 'equipped' }[]
  give(world: W, item: string, count: number): W
  take(world: W, item: string, count: number): W        // carried first, then stored, then equipped
  clock(world: W): number                               // seconds since the game began
  outlook(world: W, check: CheckRequest): Outlook       // bonus, chance, or why it is impossible
  check(world: W, check: CheckRequest, answers: Answer[]): CheckOutcome<W>
  witnesses(world: W, victim: string): string[]         // who would notice an attack right now
  save(world: W): Json
  load(json: Json): W
}
```

- Actions take over the screen. `fight` is required; trade, travel and rest are added as the game likes. Each declares its outcomes, such as `won, lost, fled, surrendered`. The story learns the outcome through `report`.
- **Fate and hostility belong to the story, and the world follows.** The engine calls `setFate` and `setHostile` within the same transaction, also after a report: if a fight reports the death of somebody who cannot die, the world is told that they are unconscious. So the two can never disagree in a save.
- A folder of content names its host in `settings` (`host: ./host.ts`). The commands load it for checking and playing. Without one they use the reference host.
- The package brings a **small reference host** (`@fukuro/story/testing`): a party, items, a clock, facts from a table, d20 against a difficulty. The fixtures, the simulation and the tests use it. `take` with too little to take takes what there is, and the engine reports a problem.

### 4.2 State

```
StoryState
  formatVersion, contentFingerprint
  seed          of this playthrough; fixed checks depend on it
  values        owner → state id → value (only what differs from the start value)
  fates         character → { is, cause, by }     alive is not stored
  hostile       characters who are hostile to the party
  quests        quest → { status, stage, objectives, outcome, because }
  held          what reactions were true at the last commit
  staged        actions still to be run, in order
  open          null | { dialogue, node, waitingFor }   where an interrupted dialogue goes on
  log           events, numbered
```

Derived states and every index into the log are computed, never stored.

## 5. Content

One kind of thing per ID prefix, as in the rules content. A file holds one definition, or several separated by `---`. **States** usually share a file.

| Kind | What it is |
|---|---|
| `state.` | A declared or derived state |
| `character.` | Somebody with a fate: name, groups, killable or not, the dialogue they start |
| `item.` | An item the story cares about: name, groups, `story: true` if it must not get lost, and **where the player can get it** (for the simulation) |
| `group.` | A name for several characters or items |
| `place.` | A place that can be entered |
| `dialogue.` | A graph of nodes with options |
| `quest.` | Stages, objectives, lock-outs, outcomes |
| `reaction.` | When something becomes true, these effects follow |
| `contribution.` | Changes other dialogues, or allows, forbids and redirects interactions |
| `playthrough.` | A test: do this, then expect that |
| `settings` | What the game director decides (5.3) |

Every definition except `settings` has a `summary` in plain language. The log, the validator and later the semantic search use it.

### 5.1 Permanent IDs

```yaml
- id: mock-beer~k7f2qd
  text: Is that beer, or is the horse unwell?
```

- The part after `~` **is** the identity. The name before it is for people, and may change; so may the text, the node and the file.
- Nodes, options, lines, objectives, stages and lock-outs have one.
- An author leaves it out. `pnpm story stamp` adds six random characters. Clones that work in parallel therefore need no coordination. If two ever collide, the validator says so.
- References write the whole ID. If the name in a reference is out of date, the validator offers the new one and `stamp` corrects it.
- Inside one dialogue, `to:` takes the name alone.
- A deleted option moves to `retired:` in its dialogue, so that old conditions and old saves still mean something. A renamed definition lists its old names in `was:`.

### 5.2 States

```yaml
id: state.innkeeper-rapport
summary: How much the innkeeper likes this character.
owner: character                # world, party, faction, character or player
kind: number                    # flag, number, stage, set or time
range: [-5, 5]
start: 0
---
id: state.innkeeper-helps
summary: He would do the character a favor.
owner: character
when: { state: state.innkeeper-rapport, of: owner, at-least: 2 }     # derived: a rule instead of a start value
```

- Numbers have a `range`. The engine keeps them inside, the simulation needs it to come to an end, and an interface can draw it.
- **Whose?** A state of a character, faction or player is always asked with `of`: `speaker`, `roller`, `main`, `anyone`, `everyone`, `owner` (in a derived state) or a named one. Without it the validator refuses. States of the world and the party need none.
- `secret: true` hides the state in explanations for the player. `hint` is the neutral phrase that is shown in its place.

### 5.3 Settings

| Setting | Values | Default |
|---|---|---|
| `npcs-killable` | yes, no; each character may override it | yes |
| `unavailable-options` | hide, grey, explain; each option may override it | explain |
| `show-reasons` | whether an available option says why it is there, such as "[Lawful]" | yes |
| `who-rolls` | main, best, player; each check may override it | best |
| `show-difficulty`, `show-chance` | yes, no | yes |
| `dice` | fixed, fresh | fixed |
| `aggro` | yes, no; each group may override it | yes |
| `unconscious-for` | a time | 8 hours |
| `host`, `casts` | the file with the host; the parties the simulation plays with | reference host, one hero |
| `missed-quests` | known, all, none; each quest may override it | known |
| `priorities` | contribution → number | |

## 6. Conditions

One language for options, quests, reactions, contributions and derived states. Conditions only read.

```yaml
all:
  - { state: state.innkeeper-rapport, of: speaker, at-least: 0 }
  - { fact: level, of: main, at-least: 3 }
  - any:
      - { held: item.cellar-key }
      - { obtained: group.keys, at-least: 2 }
  - { option: mock-beer~k7f2qd, was: never-offered }
```

| Condition | Asks |
|---|---|
| `all`, `any`, `none`, `count: [...]` with `at-least` | combinations |
| `state` with `is`, `at-least`, `at-most`, `includes` | declared and derived states; a flag needs nothing else |
| `fact` with the same comparisons | what the host knows about a character |
| `held`, `obtained`, optionally `at-least` | an item or a group: right now, or ever. With a number, `obtained` asks for the most ever held at one time, so dropping and picking up counts once |
| `option` with `was: chosen`, `refused`, `never-offered` | what was said |
| `happened`, optionally `with`, `before`, `at-least` | any other event in the log, and which came first |
| `since` with `at-least: { hours: 8 }` | time that has passed after an event |
| `quest` with `is` or `outcome`; `objective` with `is` | quests |
| `fate` with `is`; `hostile` | characters |
| `in-party`, `here` | a character travels with the party; a character is on the spot, alive and awake |

- **`refused` means offered, selectable, and never chosen.** An option that was only shown locked counts as never offered. So nobody is blamed for what they could not pick.
- `held` always looks at everything: carried, stored, equipped. There is no way to ask for one of them.
- The result is never a bare yes or no but an **explanation**: a tree of parts, each with its code, its values and whether it is met. The interface, the validator and `pnpm story why` render the same tree. For the player, secret parts become their `hint`.
- Explanations carry a code and values next to the English text, so they can be translated.

## 7. Effects and commits

| Effect | Does |
|---|---|
| `set`, `change`, `add`, `remove` | states |
| `give`, `take` with `count` | items |
| `fate: character.x` with `becomes` | alive, unconscious, dead, departed |
| `hostile`, `calm` | a character or a group |
| `quest` with `do: start, complete, fail, abandon, reveal, reopen` | quests; `reopen` only if the quest allows it |
| `objective` with `do: complete` | one objective |
| `start: dialogue.x`, `start: fight` | **staged**: runs after the commit |
| `do: name` | an effect of the host |

Nothing changes the world outside a transaction. A dialogue is one; everything else arrives as one `report`: a deal, a blow in a fight, a rest, an hour that passed.

**At a commit**

1. The effects are in the working copy already. The engine compares holdings with the last commit and logs what was gained and lost. Only this counts as *obtained*.
2. It evaluates quests, then reactions, all against the same picture of the world.
3. It applies what follows from them, in a fixed order: quests before reactions, then by ID.
4. If something changed, it goes on with 2. A reaction fires when its condition **becomes** true, at most once per commit.
5. The working copy becomes the game. The staged actions wait in the state and run one by one: `next` checks whether each still applies, the app carries it out and reports.

- Since every reaction fires at most once, this always ends. A reaction that would have fired again is reported as a loop.
- Two effects of the same round that write different values to one state: the later one in the fixed order wins, and the validator warns.
- **Inside a dialogue everything shows at once.** Conditions read the working copy: a quest just accepted is active, and an objective already met reads as done, so the innkeeper can say "You have it already?" in the same conversation. Only the lasting consequences wait for the commit: *done* sticks, *obtained* is logged, reactions fire. Until then `obtained` is true for whatever was obtained earlier or is held right now.
- **Story items stay.** An item with `story: true` leaves the player only through an effect; `mayLose` tells the game. In this round that holds for the whole game. The finer rule, that it may go once nothing needs it any more, comes with the symbols. If a host loses one all the same, the engine reports it.

**What the log records:** options offered (selectable and locked, one entry per visit of a node), options chosen, lines entered, checks with their result, items gained and lost, places entered, fates with cause, perpetrator and witnesses, attacks, fights, rests, status of quests and objectives, and whatever the host reports, such as something hidden that was found. Each entry has a number, the time, the character, and the player. A choice is logged even if its effects cancel out.

## 8. Characters, death and violence

- **Fate:** alive, unconscious, dead, departed. **Hostility** is separate and lasts until an effect ends it.
- **Whoever cannot be killed falls unconscious instead.** This is true for effects and for what the host reports. `story.mayDie(game, character)` lets a fight know beforehand.
- **Direct aggro:** the host reports an attack or a death with its witnesses. Members of the victim's groups among them become hostile, and a fight is staged. If nobody noticed, nothing happens by itself. For a killing inside a dialogue, the engine asks the host for the witnesses.
- **Unconscious is temporary:** after eight hours (a setting) the character is alive again, unless an effect wakes them earlier.
- **Only somebody who is here, awake and not hostile can be talked to.** This is the built-in answer of preflight; a contribution can allow more, for instance speaking with the dead.
- The victim of an attack becomes hostile as well.
- **A quest names whom it needs.** If one of them dies, departs or becomes hostile, the quest ends at that commit, with the reason in the journal. With `even-if: [hostile]` the quest waits, and then the simulation demands a way to make peace. Or it goes on another way, if the author gives one. `otherwise` names a stage: the quest jumps there, the stages before it count as passed. If the character is gone before the quest begins, it begins there.

  ```yaml
  needs:
    - { character: character.innkeeper, because: The innkeeper is dead. Nobody is left to return the key to. }
    - { character: character.widow, otherwise: letter-on-the-table }
  ```

- A quest marked `main: true` must have such a way for everybody it needs who can die. The validator insists.

## 9. Dialogues

```yaml
id: dialogue.innkeeper
summary: The innkeeper of the tavern, on an ordinary evening.
voice: character.innkeeper
start:
  - { to: grudge, when: { state: state.innkeeper-rapport, of: speaker, at-most: -2 } }
  - { to: counter }
early: { effects: [] }                      # what else happens when somebody walks away
nodes:
  - id: counter~a1m9zk
    tags: [tavern, small-talk]
    lines:
      - { id: l~b8s0wd, text: "What can I get you?" }
      - { id: l~c3x7rn, voice: character.witness, text: Not the stew., when: { here: character.witness } }
    options:
      - id: mock-beer~k7f2qd
        text: Is that beer, or is the horse unwell?
        summary: "Act 1, tavern: the player mocks the beer"
        effects: [{ change: state.innkeeper-rapport, of: speaker, by: -1 }]
        to: offended
      - id: calm-him~p3xq0v
        text: Sorry. Long road.
        when: { state: state.innkeeper-rapport, of: speaker, at-most: -1 }
        unavailable: hide
        check: { skill: diplomacy, dc: 15, success: friends, failure: thrown-out }
      - { id: leave~t2h6ye, text: Good night., leave: true }
```

- A node with one way on has `to:` in place of options. `to: end` ends the dialogue.
- An option can be `once: talk` or `once: ever`. **An option with a check can be tried once ever**, unless it says otherwise.
- `commit: true` on a node sets a boundary: everything before it is committed when the node is entered.
- A staged action in the middle commits first. The option says where the dialogue goes on: `then: { won: surrender, lost: end }`. The validator wants an entry for every outcome. The commit leaves the dialogue *open* in the state; once the app has reported the outcome, `resume` goes on at the right node. After loading a save from behind a boundary, `resume` goes on at that boundary.
- **Walking away early** commits what happened so far. If a loaded dialogue no longer has its node, the same rule applies.
- `summary` is required for options with effects or a check.
- Every text is found by its permanent ID. `story.texts()` lists them all for translation and voices.

**Checks.** The skill is a word that only the host understands. The request carries the skill, the difficulty, tags, the roller, and a key. With *fixed* dice the key is worked out from the playthrough, the check and the number of the attempt. So the result does not depend on who rolls, or on what was rolled before, and karmic dice stay out. With *fresh* dice the app passes a new seed when it loads. The view shows for each check who would roll, the chance, or why nobody can try.

**Contributions**

```yaml
id: contribution.bottomless-mug
summary: Whoever carries the bottomless mug can offer a drink in return.
when: { held: item.bottomless-mug }
to: { node: counter~a1m9zk }                # or { tag: tavern }
add: [{ id: offer-mug~w5d8jc, text: Try mine., to: impressed }]
remove: [order-beer~q9n4fs]                 # also lock, reword and replace
nodes: [{ id: impressed~h4r2vb, text: By all the barrels., to: counter~a1m9zk }]
```

- They run from the lowest to the highest priority, so the highest has the last word. Equal priorities go by ID, and the validator reports them if they disagree.
- **Protected** are options with `leave: true` (by the engine) and with `protected: true` (by the author). Nothing can remove, replace, lock or reword them. An attempt is an error in the validator, and has no effect in a game.
- If no option can be selected, the engine offers a plain "Leave" and reports the problem.

**Preflight** runs before every interaction: talk, open, pick up, use, trade, enter, and what the game adds. A contribution answers for a kind of interaction, a target and a condition:

```yaml
id: contribution.swarm-is-feared
summary: Nobody chats with a creature made of insects.
when: { fact: body, of: speaker, is: swarm }
preflight: { on: talk, with: group.townsfolk, redirect: dialogue.panic }     # or forbid: "reason", or allow: true
```

The highest priority wins. One redirect per interaction. The verdict changes nothing, so an interface may ask it just to highlight things.

**Hooks in code.** Three, as the brief says: *options are generated*, *option was chosen*, *preflight*. They work like the handlers of the rules:

```ts
defineStoryHook({
  name: 'offer-each-trinket', at: 'options',
  doc: 'One option per trinket in the bags.',
  params: z.strictObject({ group: z.string() }),
  reads: ['group.trinkets'], writes: [],
  run(ctx) {
    for (const item of ctx.held(ctx.params.group)) ctx.offer({ key: item, text: `Give away ${ctx.name(item)}.`, effects: [{ take: item }] })
  },
})
```

- Content refers to them by name. They keep nothing for themselves.
- `options` and `preflight` can only read. `chosen` changes things through `ctx.effect()`, with the same effects as in YAML.
- Reading or writing something undeclared throws. In a test and in the simulation that is a failure. In a game the hook is skipped as a whole and reported.
- A generated option gets the ID of its hook in the node plus its `key`, so the log can remember it.

## 10. Quests

```yaml
id: quest.lost-key
summary: The innkeeper has lost the key to his cellar.
name: The Dry Cellar
needs: [{ character: character.innkeeper, because: The innkeeper is dead. }]
stages:
  - id: search~v6k3mp
    journal: He last had it by the river.
    objectives:
      - { id: find-key~n2c8xt, text: Find the key, done: { obtained: item.cellar-key } }
  - id: return~z7w1qh
    journal: The innkeeper is waiting.
    objectives:
      - { id: hand-over~r4s6fu, text: Give him the key, done: { option: hand-over-key~y8g0la, was: chosen } }
    then: { outcome: returned }
outcomes:
  - { id: returned, status: completed, effects: [{ change: state.innkeeper-rapport, of: main, by: 2 }] }
lock-outs:
  - { id: key-in-river~m1b5oz, when: { state: state.key-is-gone }, because: The river took it., warned: false }
```

- A quest **observes**. All objectives of all stages are evaluated from the moment it starts, so whatever was achieved before counts, and stages can be skipped.
- When every required objective of a stage is done, that stage and all before it are closed. Open objectives of the earlier ones count as *passed*. `then` leads to the next stage by default, to another one, or to an outcome; it can branch with `when`.
- A done objective stays done. With `must-hold: true`, as in "still have all three crystals", it is checked anew at every commit until the quest ends or its stage is closed.
- Objectives can be `optional` or `hidden`. Alternatives are an `any` in `done`, or stages that branch.
- Status: unknown, active, completed, failed, abandoned, missed. The last four are final, unless the quest says `reopens: true`.
- **Success before failure:** outcomes are looked at first, lock-outs second.
- A lock-out closes an active quest as failed, and one that was never taken up as missed. A deadline is a lock-out with `since`.
- `visibility`: normal, surprise, secret.
- `story.journal(game)` is a view and holds nothing: known quests with their stage, visible objectives, outcome or reason.

## 11. Validator, simulation and tools

**Messages.** Each has a stable code, severity, file, line, the ID, what is wrong, and a suggested repair. `--json` gives the same for machines. `not-built-yet: true` on a definition turns errors about what is missing in it into notes.

**Read:** schema · unknown state, item, skill, fact, option or node, with the closest existing name · missing `of` · missing, doubled or outdated IDs · a node without a way out that is always open · a check without a way on after failure · a fight without an entry for each outcome · derived states that form a circle · protected options under attack · states that are written and never read, or the other way round · `main` quests without another way · lock-outs without a warning.

**Played:** the validator starts the game with the host of the content and does everything a player can do: talk to anybody, choose any option, let each roll succeed and fail, get each item from its sources, lose each item that is not a story item, kill whoever can be killed, end each fight in each way, let the time of each deadline pass. It decides the results of rolls itself, so it needs no luck. Situations that nothing in the content can tell apart are the same situation, so the search comes to an end. For big stories it looks at one quest at a time, together with everything that quest depends on, directly or not.

**What counts as stuck:** in every situation where a quest is active, its completion must still be reachable. Otherwise the engine should have closed it with a reason. A quest nobody has taken up must still be reachable or be marked as missed. The message shows the shortest way into the trap.

**Honest report:** per quest *proven* (everything was tried), *sampled* (the budget ran out; the rest are seeded random playthroughs, with their number) or *not covered*, with nodes and options that no way ever reached. Everything is played with each of the `casts`.

**Playthroughs** are content and run in the CI:

```yaml
id: playthrough.key-already-in-the-bag
summary: Whoever finds the key first has it when the innkeeper asks.
do:
  - { get: item.cellar-key }
  - { talk: character.innkeeper, choose: [ask-about-cellar~u3p7ek, promise~i0t5gn] }
expect:
  - { objective: find-key~n2c8xt, is: done }
```

A roll takes `rolls: [15]`; without it the seed decides. The validator warns if a quest has no playthrough with an unusual order, or none in which the quest giver dies.

**Commands**

| Command | For |
|---|---|
| `pnpm story check [folder]` | the validator; part of `pnpm check` |
| `pnpm story play <playthrough>` | tells one playthrough line by line |
| `pnpm story talk <dialogue>` | play a dialogue in the terminal |
| `pnpm story why <id>` | who reads and writes this, and why an option is not available |
| `pnpm story list <kind>` | the vocabulary: states, conditions, effects, tags, hooks, with an example each |
| `pnpm story new <kind>`, `pnpm story stamp` | a small valid file; permanent IDs |

**Documentation:** `docs/cookbook` gets recipes for a quest, a dialogue with a check, a lock-out, a contribution, a hook in code, a host effect, and finding out why a flag is set. `docs/authoring/story.md` is generated from the schemas, as the rules reference is.

## 12. Saving

- `{ format: 'fukuro-story-save', version, contentFingerprint, story, world }`. The world comes from `host.save`. Migrations lift old versions one at a time.
- A save during a dialogue holds the last commit. Without a boundary inside, that is the moment before the dialogue.
- **After an update of the content** the first evaluation is a catch-up: finished quests stay finished, reactions take note without firing, nothing is staged, and lock-outs that already apply mark their quests quietly.
- After loading, `resume` returns the open dialogue, or nothing.
- States and quests that no longer exist and are in nobody's `was:` are dropped, and the player is told.

## 13. What already prepares the later rounds

| Later | Prepared by |
|---|---|
| Scene pool | Staged dialogues in the state; `start` runs any dialogue without a player starting it |
| Leads, clues, nudges | The log knows places and what was found; lock-outs have IDs |
| Relationships | States with a character as the owner. **Not covered:** a state between two characters; `owner` can later be a pair |
| Assistance, rerolls | The attempt number in the key of a roll; questions in the middle of a choice |
| Claims on story items | Every condition can list the items it mentions |
| Story phases | A state plus reactions, with a lifetime on top |
| Multiplayer | Owners, players in the log, options computed per viewer |

**Passive checks today:** `rules` rolls Perception when something hidden comes into view during a fight, and reports `found`. The host passes that on, and a condition asks `happened: found`. `story` rolls nothing passive in this round. One gap is in `rules` and not here: a failed passive check is never shown, while the product spec wants it visible by default and switchable per skill. That is a small pull request of its own.

## 14. How we know it works

- **The 13 points of the brief**, one test each, in the tavern (`packages/story/examples/tavern`). The engine's own tests use tiny content inside the test file.
- **A second fixture**: the maintenance computer of an abandoned orbital greenhouse. No people, no fights, no inventory to speak of. A test makes sure that no word of either fixture appears in `src`.
- **Save anywhere:** in simulated games, save after every step, load, go on: the same log.
- **Same input, same result**, over random playthroughs with several seeds.
- **Stuck on purpose:** small broken quests, each of which the validator must catch with the right code and way. And the repaired version of each, which it must let pass.
- **The agent test:** a fresh agent gets the repository and a few sentences about a quest. It must deliver it with a playthrough, without changing `packages/story/src`. What it stumbles over gets fixed in the documentation, and a new agent tries again.

## 15. Order of work

Tests first. Pull requests always go against `master`, one per milestone, each with green checks. Merging is up to Chris.

1. **Ground:** content, IDs, states, conditions that explain themselves, effects, log, reference host, save and load.
2. **World:** transactions, commits, reactions, quests, fates, aggro, staged actions.
3. **Talk:** dialogues, checks, contributions, protection, hooks, preflight. The tavern passes points 1 to 12.
4. **Proof:** validator, simulation, playthroughs, commands, the second fixture. Point 13.
5. **Agents:** recipes, reference, README, the agent test.
6. **Real heroes** (decision 6): a host in `crpg`. A hero of the rules engine talks to the innkeeper with their own Diplomacy, and items of the story are items in their bags. It shows whether the interface of 4.1 fits before other things are built on it. It adds no interface to Studio.

## 16. Technology and risks

TypeScript, Zod for schemas, `yaml` for reading files (only in the entry for Node), Vitest, fast-check. Nothing else at runtime.

| Risk | Answer |
|---|---|
| The search grows too fast | Ranges for numbers, one quest at a time, a budget, and a report that says so. Tried out early in milestone 4 with a quest made to be nasty |
| The log gets big over a long game | One entry per visit, indexes are computed. We measure a simulated long game in milestone 2 |
| The conditions grow into a programming language | The list in section 6 is closed. What it cannot say becomes a hook in a later round |
| The host interface fits only our reference host | Milestone 6 |

## 17. Left to the builder

File layout, internal names, the wording of messages, colors in the terminal, the content of both fixtures within the brief, the size of the search budget, and the order inside a milestone.

## 18. Corrected while building

- **`voice:` in place of `speaker:`** on dialogues, nodes and lines. In conditions `speaker` is the character of the player, so one word meant two people.
- **The view is part of `Talk`** and is worked out once when a node is entered. Worked out later, an option that depends on "never offered" would vanish because it was just shown.
- **`talk` and `resume` return a `Step`** like everything else: a first node can already have a boundary or be the end.
- **`paused`** is a status of its own: the conversation waits for a fight.
- **`next` returns the game too**, because taking an action from the queue changes it.
- **States of a faction** belong to a `group.` and are asked with `of: group.x`. Characters and items list their `groups:`.
- **Preflight has `even-if:`** (`dead`, `unconscious`, `departed`, `hostile`, `away`). Only a rule that names what the engine refuses for can lift it. Otherwise any general "allow" would let the dead talk.
- **`story: true` is checked at every report.** The engine cannot stop a host from losing an item, but it says so.
- **Moments of a conversation are part of the search.** Every moment is played on from only once, whatever led to it. That made the search five times faster.
- **The search ends where a quest is over for good.** Sixty random games look for faults beyond that point, and each of them is saved and loaded.
- **Who talks in the search:** the main character, and everybody in the party who differs from them in a fact that this part of the story asks for. Rapport of others is not played through.
- **Facts stay as the cast has them.** What depends on a level needs a cast of that level.
- **`finish:` in a playthrough** ends a fight, with `dead:` for those who fell and `choose:` for the conversation that goes on.
- **Contributions can add `lines:`, lock-outs have `effects:`.** The first agent that wrote a quest from the recipes alone missed both.
- **Two quests at one place do not multiply each other.** A contribution counts for a quest only if it takes something away from it, or changes what the quest asks for. Before, a harmless option of a second quest made the first one too large to prove. Such a quest now gets the warning `not-proven`, with the list of what it depends on.
- **`thing: true`** on a dialogue: a lamp or a lever is no person who can be killed or offended.
- **A game can bring definitions along:** the host module may export `definitions`, so a story can give away every item of the rules without describing it.
