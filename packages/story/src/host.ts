// Everything the story needs from outside. A game implements this once; the story never looks into the world itself.
import type { Json } from './names.ts'
import type { StoryContent } from './content.ts'
import type { FateName } from './schema.ts'
import type { StoryState } from './state.ts'

export const PARAM_KINDS = ['text', 'number', 'flag', 'character', 'item', 'place', 'dialogue', 'merchant', 'act', 'any'] as const
export type ParamKind = (typeof PARAM_KINDS)[number]
/** Parameters by name. A name with a question mark at the end may be left out. */
export type ParamsOf = Record<string, ParamKind>

/** The words of a game, as plain data. The validator needs nothing else to read content. */
export interface Vocabulary {
  skills: string[]
  /** Skills by kind, such as "knowledge". Those of the kind "talking" win somebody over: with "who-rolls: by-skill" whoever talks rolls for them. */
  kinds?: Record<string, string[]>
  facts: Record<string, { kind: 'flag' | 'number' | 'text' | 'set'; values?: string[]; doc?: string; /** It changes with who is in the party. */ company?: boolean; /** Other facts that decide this one. The validator then sees that something moves, before this fact changes. */ from?: string[] }>
  /** `tells`: the event that is written down with it, with the same fields.
   * `changes`: which facts it can change, besides those of the characters it names. "nothing", such as another scene or another look; "party", only who is in it; normally "world", any; or a list of facts, if it leaves everything else as it is, such as a blessing that lies on somebody. A roll that gets easier by it does not count. The proof follows only what matters. */
  effects: Record<string, { params: ParamsOf; doc?: string; tells?: string; changes?: 'nothing' | 'party' | 'world' | string[] }>
  /** What takes over the screen, with the ways it can end. "fight" is required. */
  actions: Record<string, { params: ParamsOf; outcomes: string[]; /** Outcomes a dialogue does not have to mention, and the one that stands for them there. */ otherwise?: Record<string, string>; doc?: string }>
  /** Events the game reports, beyond those the engine knows. */
  events: Record<string, { params: ParamsOf; doc?: string }>
  /** What an entry in the stock of a merchant may say with "as". Without it nothing is checked. */
  goods?: ParamsOf
  /** The movements that lines may name with "gesture". Without it they are not checked. */
  gestures?: string[]
  /** The faces that lines may name with "mood". Without it they are not checked. */
  moods?: string[]
  /** Kinds of interaction beyond talk, open, pick-up, use, trade and enter. */
  interactions: string[]
  /** Those of them that can wait until the player has answered a question: `ask` in a preflight. */
  asks?: string[]
}

export interface Holding { item: string; count: number; where: 'carried' | 'stored' | 'equipped' }
export interface CheckRequest {
  /** The permanent ID of the option. */
  check: string
  skill: string
  dc: number
  tags: string[]
  roller: string
  /** Who is on the other side. */
  against: string | null
  attempt: number
  /** The author has an outcome of its own for a natural 1, or for a natural 20. Then a 1 always fails, and a 20 always succeeds. */
  one: boolean
  twenty: boolean
  /** With fixed dice: roll with this and leave your own dice alone. Null: roll as usual. */
  seed: number | null
  /** Ids of the helps that somebody has asked for, in the order in which they are done. */
  with?: string[]
  /** none: nothing helps here. */
  help?: 'all' | 'none'
  /** Tags of helps that somebody on the other side notices. Such a help is never given by itself. */
  notices?: string[]
  /** How often it was rolled before. Each of these rolls has its price. */
  again?: number
}
/** Something that makes a roll easier, such as a spell of a companion. */
export interface Help {
  /** Stays the same as long as the world does. */
  id: string
  name: string
  text: string
  /** The character who does it. Null: a thing out of the bag. */
  by: string | null
  /** What the bonus grows by with this alone. */
  gain: number
  /** rest: comes back with a night. used: gone for good. */
  cost: 'free' | 'rest' | 'used'
  /** What it costs, in words. Empty if it is free. */
  price: string
  /** So often it can still be done. Null: nobody counts. */
  left: number | null
  /** How long it works, in words. */
  lasts: string
  tags: string[]
  /** Somebody on the other side would notice. */
  noticed: boolean
  /** It has a bad side as well. */
  drawback: boolean
  /** Others who could do the same, and weaker ones of the same kind. Only one of them counts, so they are left out. */
  others: { name: string; by: string | null; gain: number }[]
}
export interface Helps {
  /** What costs nothing and is done without a question. */
  given: Help[]
  /** What can be chosen: one of each kind, the strongest, and of equals the cheapest. */
  offers: Help[]
  /** The cheapest choice that no other one beats. Nothing that is noticed or has a bad side. */
  best: string[]
  /** Everything at once, whatever it costs. */
  most: string[]
}
type Goal = Pick<CheckRequest, 'dc' | 'one' | 'twenty'>
/** Whether a d20 is enough. For hosts without rules of their own. */
export const beats = ({ dc, one, twenty }: Goal, natural: number, bonus: number): boolean => (one && natural === 1 ? false : twenty && natural === 20 ? true : natural + bonus >= dc)
/** How many of the twenty faces are enough, from 0 to 1. */
export const chanceOf = (goal: Goal, bonus: number): number => Array.from({ length: 20 }, (_, i) => i + 1).filter((n) => beats(goal, n, bonus)).length / 20
export type Outlook = { possible: true; bonus: number; chance: number } | { possible: false; because: string }
export interface Question { id: string; text: string; options: { id: string; text: string }[] }
export type CheckOutcome<W> =
  | { status: 'rolled'; world: W; success: boolean; natural: number | null; bonus: number; total: number; /** Names of what has helped. */ helps?: string[]; /** Somebody has noticed it. */ noticed?: boolean }
  | { status: 'question'; question: Question }
  /** Something that was asked for cannot be done after all. Nobody has rolled. */
  | { status: 'refused'; because: string }

/** Something the player has achieved: a check that succeeded, or a quest that was completed. */
export interface Deed {
  what: 'check' | 'quest'
  /** The permanent ID of the option, or the quest. */
  id: string
  /** How a quest ended. */
  outcome: string | null
  /** What the author says it is worth. 1 is the usual, 0 nothing. */
  worth: number
}

export const PRONOUNS = ['she', 'he', 'they'] as const
export type Pronoun = (typeof PRONOUNS)[number]

/** W is the state of the world: plain data that is never changed in place. Every method that changes something returns a new one. */
export interface Host<W> {
  vocabulary: Vocabulary
  party(world: W): { main: string; present: string[]; reserve: string[] }
  /** Who comes along and may roll as well, without being of the party, such as a clever dog. They cannot talk: skills of the kind "talking" are not for them. */
  helpers?(world: W): string[]
  /** Who is on the spot, party or not. The story itself knows who is dead. */
  here(world: W): string[]
  fact(world: W, name: string, character: string): Json
  /** What texts call somebody: <name>, and <she/he/they>. What it leaves out comes from the character of the story, and is "they". */
  person?(world: W, character: string): { name?: string; pronoun?: Pronoun }
  holdings(world: W): Holding[]
  /** "where" is only a wish, for tests. */
  give(world: W, item: string, count: number, where?: Holding['where']): W
  /** Carried first, then stored, then equipped. */
  take(world: W, item: string, count: number): W
  /** Seconds since the game began. */
  clock(world: W): number
  apply(world: W, effect: { do: string; with: Record<string, Json> }, who: string | null): W
  /** The world follows the story. */
  setFate(world: W, character: string, fate: FateName): W
  setHostile(world: W, character: string, hostile: boolean): W
  /** Who would notice an attack on this character right now. */
  witnesses(world: W, victim: string): string[]
  outlook(world: W, check: CheckRequest): Outlook
  /** The same check runs again with the answers so far, from the same world, if it asked a question. */
  check(world: W, check: CheckRequest, answers: string[]): CheckOutcome<W>
  /** What could help with this roll. "with" says what is chosen already. Without it nothing helps. */
  helps?(world: W, check: CheckRequest): Helps
  /** What another roll after a failure is paid with. Null, or no such method: there is no other roll. */
  again?(world: W, roller: string): { name: string; left: number; most: number } | null
  /** The world before a roll, but with dice that have moved on. */
  rolled?(before: W, after: W): W
  /** Once for every deed, at the end of its commit: for games that give something for it, such as experience. The validator does not call it. */
  follow?(world: W, deed: Deed): W
  /** For worlds whose own code wants to know about the story: how it stands now. Comes at the end of every commit and after loading, and the world changes in no other way. */
  hand?(world: W, story: StoryState, content: StoryContent): W
  save(world: W): Json
  load(json: Json): W
}
