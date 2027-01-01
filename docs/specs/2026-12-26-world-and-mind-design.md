# World and mind: data formats and APIs

*2026-12-26. The technical spec behind the approved product spec "World and Mind". Status: approved by Chris on 2026-12-26. Stage 1 is built; section 13 says what became different. Marked **(call)**: a decision made while writing this; change it if you disagree.*

## 1. What this is

The product spec says what the system must do. This one says how it lies in files, in memory and in saved games. Two packages are new, `world` and `mind`, and `crpg` connects them with the rules and the story.

**Would be a failure even if all tests pass:** a second grid or a second way to walk next to the first; an enemy that is only *asked* not to cheat; a room that an agent cannot build and check as text; a player who waits.

## 2. The five ideas everything hangs on

1. **The running game is the story's game with a bigger world.** The story engine already holds two values, its own state and the state of the world, and commits or rolls back both together. So positions, doors and patrols go into that world. One state, one save, and a conversation that is taken back also takes back the door it opened. **(call)**
2. **A location is `x, y, layer`.** Whether two spots belong together is found by their heights and what stands between them, never by comparing layers.
3. **Battle squares are a window, handed to the rules as plain data.** `world` cuts it out, `rules` moves on it. The keys of squares stay as they are: `"7,3"` is layer 0, `"7,3,1"` is layer 1. Maps, saves and tests we have keep their meaning. **(call)**
4. **An enemy thinks inside an imagined game.** From what it has perceived we build a complete state for the rules: only the creatures it knows of, where it believes them to be, with guessed hit points and other dice. The mind gets this state and nothing else, and uses the same functions of the rules as everybody. It cannot cheat, because the truth is not in the room. **(call)**
5. **Time runs in beats.** Ten beats are a second, sixty beats are a round. The app only says how many beats have passed; everything else follows from that and can be repeated exactly. **(call)**

## 3. Units

| What | Unit |
|---|---|
| Places on the ground | squares of 5 feet, with fractions; cells are quarters of a square |
| Heights | feet, everywhere: scenes, grid, saves, falling |
| Time | beats; the rules keep counting rounds |

## 4. Packages

| Package | May import | New files |
|---|---|---|
| `world` | nothing | `shapes`, `grid`, `ways`, `squares`, `sight`, `light`, `sound`, `patrols`, `places` |
| `settings` | nothing | the inheritance chain, about one file **(call: a package, so that `world` and `mind` stay clean)** |
| `mind` | `rules`, `world` | `perceive`, `imagine`, `learn`, `plan`, `score`, `choose`, `reasons` |
| `crpg` | `rules`, `story`, `portraits`, `world`, `mind`, `settings` | `ground`, `run`, `march`, `meet` |

`scripts/check-imports.ts` enforces it.

## 5. The ground

### 5.1 What goes in

Plain data. `crpg` makes it from a scene, another game from whatever it has.

```ts
interface GroundPlan {
  size: [number, number]
  shapes: Shape[]
  /** A landscape, already sampled: one value for each cell. */
  terrain?: { height: number[]; blocks: number[]; rough: number[] }
  gates: Gate[]        // doors and trapdoors: shapes that come and go with a state
  links: Link[]        // what no shape reveals
}
type Shape =
  | { kind: 'floor';  area: Area; height: number; thickness?: number }          // also a bridge
  | { kind: 'slope';  area: Area; from: number; to: number; steps?: boolean }   // stairs and ramps
  | { kind: 'solid';  area: Area; bottom: number; top: number; blocks: 'movement' | 'sight' }
  | { kind: 'hole';   area: Area; height: number }
  | { kind: 'rough';  area: Area }
type Area = { at: [number, number]; size: [number, number]; turn?: number; round?: boolean }
interface Gate { key: string; shape: Shape; when: string[] }     // there while the object is in one of these states
interface Link { kind: 'ladder' | 'rope' | 'climb' | 'jump' | 'teleport'; from: Spot; to: Spot; oneWay?: boolean; check?: { skill: string; dc: number } }
```

### 5.2 What comes out

```ts
interface Location { x: number; y: number; layer: number }

buildGround(plan: GroundPlan): Ground
ground.heightAt(at) · clearanceAt(at) · locate(x, y, height) · walkable(at, width)
ground.ways                                    // the net: passages, rooms, transitions, and which rooms are connected
findWay(ground, from, to, walker): Way | null  // null at once if the net knows of no way
steer(ground, from, direction, distance, walker): Location   // slides along walls
squares(ground, area, state): BattleMap        // the window for a fight
sees(ground, from, to, state): 'clear' | 'cover' | 'blocked'
describe(ground, what): string                 // every overlay of the editor, as text
interface Walker { width: number; height: number; opens: boolean; keys: string[]; avoids: string[]; drops: boolean }
```

- Chunks of 64 × 64 cells in typed arrays: height, clearance, flags. They are built when first needed and never saved.
- **Layers** are found by growing: a surface spreads to neighbours that can be stepped on, and begins a new layer where it would come to lie above itself. That is what a spiral staircase does. The order is fixed, so the same scene always gets the same numbers.
- Drops are found at every edge, one way, with their height. No way uses them unless the walker says so.

### 5.3 In a scene

New and optional; the scenes we have stay valid.

```yaml
begins: walking          # or: fight
floors:
  - { key: bridge, asset: deck.planks, at: [14, 8], size: [3, 10], height: 10 }
stairs:
  - { asset: stairs.stone, from: [14, 16], to: [14, 20], width: 2, bottom: 0, top: 10 }
objects:
  - { key: cellar-door, kind: door, asset: door.oak, from: [9, 4], to: [10, 5], state: locked, key-item: item.brass-key, dc: 20 }
  - { key: hatch, kind: trapdoor, asset: door.hatch, at: [6, 6], size: [1, 1], height: 10, state: closed }
  - { key: winch, kind: lever, asset: prop.lever, at: [3, 9], does: [{ set: hatch, to: open }] }
links:
  - { kind: ladder, from: [6, 7, 0], to: [6, 7, 10] }
```

Doors know `open`, `closed`, `locked`. Levers know `up` and `down`, and what they set off is a list of the same small effects. The story hears of each change as an event.

### 5.4 For the rules

`Point` changes from `x, y, elevation` to `x, y, layer`; the height comes from the map. The map gets fields that may all be left out:

```ts
BattleMap = {
  width; height; walls; obstacles; difficult       // as today
  origin?: [number, number]                        // where the window lies in the world
  heights?: Record<Key, number>                    // squares on higher layers exist only if they are listed here
  holes?: Key[]                                    // no floor, but one can look across
  edges?: string[]                                 // "3,4|4,4": a thin wall between two squares
  tight?: Key[]                                    // passable only by squeezing
  links?: { from: Key; to: Key; kind: string; cost: number }[]
}
```

A door askew to the squares: `world` compares both views. Where the cells connect and the squares don't, it opens the squares along the way as `tight`. The rulebook's squeezing applies there: double cost, −4 to attack and to armour class.

### 5.5 Saved games

Format 3 of the rules: every `elevation` becomes `layer: 0`. Saves of the Studio from before are lifted: whoever stood on a square stands on its middle.

## 6. The running game

```ts
interface StoryWorld {                 // exists; the lower half is new
  game: GameState; creatures: …; here: …; stash: …
  scene: string
  places: Record<CreatureId, { x: number; y: number; layer: number; height: number; facing: number }>
  beat: number                         // 0 to 59 within the round of game.clock
  objects: Record<string, { state: string }>
  cells: CellEffect[]                  // web, fog, fire: area, until when, what they do
  march: { leader: string; formation: string; alone: Record<CreatureId, 'stay' | 'free'> }
  rounds: boolean                      // round-based mode outside a fight
  patrols; awareness; sides            // stage 2
  minds: Record<CreatureId, MindState> // stage 3
}

act(run, order, deps): { run, events } | { rejected: string }
type Order =
  | { do: 'pass'; beats: number; unseen: CreatureId[] }     // unseen: whom the camera does not see
  | { do: 'go'; who; to: Location } | { do: 'steer'; who; direction: [number, number] }
  | { do: 'use'; who; object: string; how: string }
  | { do: 'stay' | 'follow' | 'formation' | 'sneak' | 'rounds' | 'attack'; … }
```

During a fight the positions are those of the encounter. When it ends, they are written back. There are never two that count at the same time.

## 7. Settings along the chain

```yaml
id: kind.bandit
under: kind.human
traits: [trait.pack-hunter]
values: { courage: 0.3, flees: true, hears-fights: 60 }
```

```ts
interface Dial { id: string; default: …; range?: [number, number]; clever?: 'up' | 'down'; doc: string }
resolve(chain, dials, { phase, difficulty, script }): Record<DialId, { value; from: Step[] }>
```

A creature names its kind with `kind:`, in its definition or in the scene. `from` lists every step that touched the value, for the editor.

## 8. The mind

```ts
perceive(truth: GameState, ground, who, before: MindState): MindState          // the only place that reads the truth
imagine(mind: MindState, content): Imagined                                    // the state it believes in
think(imagined: Imagined, ground, character, mind, seed): Thought

interface MindState {
  known: Record<CreatureId, { at: Location; round: number; by: 'sight' | 'sound' | 'word'; health: 'unhurt' | 'hurt' | 'bleeding' | 'staggering' | 'down'; guess: { hp; ac; damage } }>
  learned: Record<CreatureId, { about: string; worked: number; failed: number; round: number }[]>
  plan: Goal[]; intention: Intention | null; seed: number
}
interface Intention { what: { deed: string; target?: string }; from: Location; points: number; because: Reason[]; since: number }
interface Reason { why: string; about?: string; points: number }               // why: a word from a list, such as "helpless" or "hurt-me"
interface Thought { intention; command: AnyCommand; considered: Candidate[]; mind: MindState }
```

- **Candidates:** squares × deeds, judged roughly, the best `breadth` closely. The rough part is one path search and one map of threats per turn, never one per target.
- **Points** are hit points gained or saved, as a share of what a creature of this level usually does in a round. So 1.0 means "a good normal turn" for a goblin and for a dragon.
- **Drawing:** drop what is far below the best; softmax over deeds; then the square.
- `evaluate` on an ability says what it is worth if its effect cannot be read from its data.

## 9. Rooms with a meaning (stages 2 and 4)

```yaml
groups:
  - { key: gang, faction: faction.bandits, as: foe, members: [b1, b2, chief], leader: chief }
patrols:
  - { key: night-watch, who: [guard], route: there-and-back, points: [{ at: [4, 2] }, { at: [10, 9], wait: 15, do: look-around }, { at: [16, 18] }] }
places:
  - { key: loft, means: [shoot, cover], at: [15, 9], height: 10, room-for: 2, shown: open }
  - { key: catapult, means: [work], at: [2, 2], post: [crew-1, crew-2], object: catapult }
fights:
  - key: wall
    events: [{ when: { round: 3 }, do: [{ enter: [r1, r2], at: wall-top }] }]
    goals:  [{ hold: { rounds: 5 }, then: won }]
    phases: [{ of: chief, when: { done: ritual }, traits: [trait.ascended] }]
```

## 10. How it is proven

- Tests first; the 21 points of the acceptance test are 21 tests with these names.
- One truth: for random rooms, whatever can be walked can also be fought through, and a figure never stands in a wall.
- Repeatable: the same orders give the same state, also with saving and loading after each one.
- No cheating: change what an enemy cannot know, and its thought stays the same to the last letter.
- Counted, not timed: tests limit cells visited and candidates judged. Times are only reported.

## 11. What the player sees after stage 1

A test scene with a bridge, a path below it, a spiral staircase, a hatch and a crooked door. The leader walks by click or stick. The rest of the party, formation and guards follow in stage 2. Bridge, stairs and hatch get simple looks built by code.

## 12. Questions for Chris

1. **How fast does a party walk outside of fights?** Decided by Chris on 2026-12-26: double pace, 60 feet per round, the same for everyone. The rulebook's walk would feel like crawling. In round-based mode and in fights each hero has their own speed.
2. **Does a scene begin with walking?** Decided by Chris on 2026-12-26, for new scenes: Play starts with walking around, until somebody notices the party or attacks. `begins: fight` changes it per scene. The four arenas we have keep beginning with the fight, so quick trials stay quick.

## 13. What became different while building

Later, 2026-12-28:

- The player chooses how fast the party walks outside of fights: 100 to 300 % of the double pace, 200 % to begin with. It is `haste` in the orders `pass` and `steer`, not a part of the world, so saves know nothing of it.
- It is the feet and not the clock. Effects, rounds of guards and villagers go on as always.
- `nearDanger` says when it is no moment to hurry: an enemy the party can see from 75 feet (15 more than they are noticed from), or a suspicious one. Those who lie in wait or stand in the dark do not count, or slowing down would give them away. On tiptoe and round by round haste does not count.
- Later, 2027-01-01: how fast everybody moves in a fight is an option beside it, `battle` in `settings.ts`, and as fast as outside to begin with. The stage knows it as `march`, squares a second. Only the picture changes, so neither the rules nor saves know of it.

Stage 1:

- The ground is one block of typed arrays for a region, not chunks of 64 × 64 cells. A scene of 80 × 80 squares fits easily. Chunks come back when regions are streamed.
- Doors and hatches are not baked into the ground. Each way asks for their state, so opening one builds nothing anew.
- The party already follows its leader, with formations and waiting, because walking alone through a scene with four heroes was no use to anybody. Letting go of the party in every other sense stays in stage 2.
- Two squares can touch and still have a wall between them (`edges`), and one square can hold two places on both sides of a slanted wall.
- Who joins a fight: everybody hostile who could walk to the party without opening a door. Stage 2 replaces this by what they notice.
- Floors, stairs and objects are written into the scene file. The Studio shows them; its editor gets them in stage 4.

Stage 2:

- Factions are the groups a story already has. `as` and `toward` were added to them. A scene without a story may describe its own.
- Guards look every half second of the game, not all the time, and keep a roll for a minute. So nobody gets seen just because the game asked often.
- Sneaking is heard further than walking (30 to 15 feet), because hearing it only allows a roll. Walking within 15 feet is simply heard.
- Lamps of the picture are the lamps of the rules. Nobody writes light twice.
- `fled` and `parted` are new outcomes of a fight. Stories that know only `won` and `lost` take them as lost.
- Heroes on the ground whose friends flee are carried off with an injury. A game can choose captivity or death.
- Heroes who left a fight walk by themselves, or the player leads them round by round beside the fight.
- Scenes are checked: groups without a faction, patrols without a way, locked doors on a round.
- No torch to buy yet. The rule `sheds-light` is there for it.

Stage 3:

- A mind imagines a whole `GameState` and asks the rules what it could do in it. So there is no second set of rules for thinking, and everything a mind doesn't know is either missing there or a guess.
- Minds are kept beside the state of the fight, not in it: `Minds { by, groups, seed }`. The rules never see them. The Studio saves them with the fight; a save without them, or with ones nobody can read, begins with new minds.
- There is no `evaluate` in code. `worth` on an action, a number or a formula, was enough for everything that a handler hides.
- The difficulty multiplies 0.35, 1 and 1.8. Above 1 it comes closer to the ceiling and never reaches it.
- What costs nothing is not a deed: a mind takes up a stance such as Power Attack if the blow it is about to strike gets better by it.
- Readied actions were built and taken out again: they made nobody better.
- Tripping, disarming and pushing are not among the deeds yet. Neither are marked ways to flee (stage 4): somebody who flees goes where it is furthest from everybody.
- Every hero hears what enemies shout. Creatures have no languages in the rules yet.
- The old simple mind stays for comparing: `pnpm sim --simple heroes`.

The worker, after stage 3:

- Minds think in a web worker, and long ways are looked for there. No memory is shared, so no page needs special headers for it.
- The main thread looks around for a creature (`perceive`, `imagine`) and sends a `Glance`: the picture this creature has, plain data of about 30 kB. The true state never leaves. Back comes a `Musing`: what it wants to do, and its mind afterwards. The main thread carries it out.
- Thinking is a generator that hands out glances and goes on with musings. `think` finishes it here, `ponder` finishes it with a worker. So there is one way of thinking and two places for it.
- With 12 creatures at the table a thought kept the main thread busy for about 35 ms. Now it is about 3 ms, and 0.3 ms for the copy.
- Without a worker, or if it breaks or stays silent for four seconds, everything goes on here, with the same result.

Stage 4:

- Whole numbers for creatures and points of a patrol mean a square, and they stand in its middle. Decimals are exact. Before, everybody stood on a corner until they took a step.
- Barrels, devices and levers are one mechanism of the rules: a `Fixture` with a state, a price for using it, and an action. Doors in a fight use it too. Heroes and minds see the same things through the same options.
- Work that takes rounds is a property of an action (`rounds`), so a ritual needs no code. A blow breaks it off by the rules for concentration, unless the action is `steady`.
- A place is worth something by role, from the content (`meaning.*`). The engine knows no meaning by name.
- A plan is data: events, phases, goals and orders. Scripts answer with points or a command. A command goes through the rules like any other, six times in a round at most, so a script that wants to walk through a wall does nothing.
- Phases are extra layers of manners and features. They end with the fight.
- Goals that are won send the others away. They do not count as killed.
- One atlas draws the map for authors, as text and as a picture. The Studio and `pnpm map` use the same code.
- The inspection has a code for each finding, faults and hints. `pnpm game . check --json` gives them to programs.
- The simulator plays whole scenes with `Stage`, compares difficulties, measures how long enemies think in a round, and reports fights that never end.
- Initiative can be shared by creatures from one stat block, a setting that is off. They act one after another, not at the same moment. Those who come later roll for themselves.
- Minds change weapons. Without it an archer with a sword in hand stood on the battlements and waited.
- What the party has seen is kept as one digit for every four squares and saved. The map window of the player is not built, only what it needs.

- The gate of this stage was tried out: an agent that was allowed to read only the documentation and the examples built a hall on two floors with a new people, a patrol, a post, a lever, a wave and a goal. The check passed at the first try, and all fights ended. Its complaints led to better messages, to `never-happens` for events that cannot happen, and to a simulator that counts how often each event did.

Not built, on purpose or not yet:

- Overlays for hearing, a tactical view with arrows, levels 2 and 3 of mind reading, a report without words. Section 22 of the product spec stays out as well.
- Heroes and enemies have no languages, so everybody understands what is shouted.
- Levers do what their action says only in a fight. Outside of one they set objects.
- The map as text does not show walls thinner than half a square. The picture does.
