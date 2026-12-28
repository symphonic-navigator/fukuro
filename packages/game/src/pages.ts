// What each page of the book gets: data ready to be shown, and orders. Ours get exactly the same as those of a game.
// Games are built on this: fields may be added, but not changed or removed. How a page is handed over: docs/cookbook/hand-a-page-over.md
import type { PointerEvent } from 'react'
import type { Person } from './contract.ts'

/** Something that lies on somebody: a condition, a spell, a stance. */
export interface Effected { name: string; harms: boolean; /** The name of a symbol, and its color. */ glyph: string; color: string }
/** One of the player's own, for the pages of the book. */
export interface Hero extends Person {
  /** "Fighter 3, Rogue 1" */
  classes: string
  kin: string
  dead: boolean
  /** False: stays at home, or waits in the camp. */
  along: boolean
  effects: readonly Effected[]
}

/** A quest the player knows of. */
export interface Quest {
  id: string
  name: string
  main: boolean
  status: 'active' | 'completed' | 'failed' | 'missed'
  /** What the journal says about it now. */
  text: string
  /** Why it ended, or null. */
  because: string | null
  objectives: readonly { id: string; text: string; status: 'open' | 'done' | 'passed'; /** One can do without it. */ optional: boolean }[]
  /** What is to be done next, or null. */
  next: string | null
  /** Somebody knows where it goes on. */
  placed: boolean
}
/** Something on the map. */
export interface MapMark {
  id: string
  kind: 'goal' | 'hero' | 'person' | 'object' | 'camp' | 'place' | 'secret' | 'pile' | 'story' | 'passage' | 'landmark'
  name: string
  /** What it is, or what there is to do. May be empty. */
  words: string
  /** The name of a symbol, or null: a dot is enough. */
  glyph: string | null
  /** In squares, from the upper left corner. */
  at: { x: number; y: number }
  /** The hero who stands there, or null. */
  hero: string | null
  /** The hero goes first. */
  leads: boolean
  /** The quest that goes on there, or null. */
  quest: { id: string; name: string; followed: boolean } | null
}
/** Something a creature can do or is, in words. */
export interface Told { id: string; name: string; text: string }
export interface BeastPart {
  id: 'defence' | 'nature' | 'attack' | 'gifts'
  /** The party knows it from this very creature, or from others of its kin. Null: not yet, and then the creature has null for it. */
  how: 'own' | 'kin' | null
  /** Names of the kin. */
  from: readonly string[]
  /** What the party knows of it although the whole is not known yet. */
  some: readonly Told[]
  /** Who may find it out at the next meeting, in a sentence. `who`: the hero who can, or null. Null: it is known already. */
  finder: { who: string | null; words: string } | null
}
/** A creature, as far as the party knows it. What it does not know is null, so no page can give it away. */
export interface Beast {
  key: string
  name: string
  text: string
  /** "Medium undead" */
  kind: string
  /** "1/2" */
  challenge: string
  met: number
  beaten: number
  /** Where the party first met it, or null. */
  place: string | null
  /** There is something the player has not read yet. */
  fresh: boolean
  /** Always all four, in the same order. */
  parts: readonly BeastPart[]
  defence: { hp: number; ac: number; touch: number; /** Armor class before it has noticed anybody. */ flat: number; fort: number; ref: number; will: number; /** What a maneuver has to reach. */ cmd: number } | null
  nature: {
    /** "Cold iron", "Fire", "Good weapons" */
    hurts: readonly string[]
    /** What is taken off each hit. `but`: words for what gets through, or nothing at all. */
    reductions: readonly { but: readonly string[]; amount: number }[]
    resists: readonly { what: string; amount: number }[]
    immune: readonly string[]
    /** 0: none. */
    spellResistance: number
    /** Hit points each round. */
    heals: number
  } | null
  attack: {
    /** `crit`: "19–20 ×3", or empty if it is as with everybody. */
    attacks: readonly { name: string; count: number; bonus: number; dice: string; damage: number; crit: string }[]
    /** Feet for each move. */
    speed: number
    initiative: number
    /** By their short names: str, dex, con, int, wis, cha. Null: it has none. */
    scores: Readonly<Record<string, number | null>>
  } | null
  gifts: readonly Told[] | null
  /** Its skills, or null: not known. */
  trained: readonly { name: string; bonus: number }[] | null
}
/** Everything about a skill or a spell, for <Facts>. */
export interface FactSheet {
  name: string
  /** Below the name: "Level 1, Standard action" */
  line: string
  text: string
  /** The name of a symbol, and its color. */
  glyph: string
  color: string
  /** What it costs: free, swift, immediate, move, standard, full. */
  cost?: string
  facts: readonly { name: string; value: string }[]
  /** Why it cannot be used now, or null. */
  problem: string | null
}
/** Something a hero can do. */
export interface Skill {
  key: string
  name: string
  /** The ID of its kind: attack, ability, stance, maneuver, tactic, potion, device, spell. */
  kind: string
  /** Of a spell. Null: it is none. */
  level: number | null
  glyph: string
  color: string
  /** How many are left, or null: nobody counts. */
  left: number | null
  /** "Standard action" */
  cost: string
  /** It lies in the bar. */
  inBar: boolean
  /** The player has marked it, to make a group. */
  marked: boolean
}
/** A spell somebody can prepare. */
export interface Spell {
  id: string
  name: string
  glyph: string
  color: string
  level: number
  /** So many lie in the slots. */
  count: number
  /** So many of them can be cast today. */
  ready: number
  /** The level of the slot one more would go into, or null: there is no room. */
  goes: number | null
  /** One more could be cast today. */
  atOnce: boolean
}
/** What everybody prepares, under a name. */
export interface SpellPlan {
  name: string
  /** What it would change. Nobody: they are not with you. */
  people: readonly { id: string; name: string; changes: readonly { id: string; name: string; glyph: string; color: string; /** Below 0: so many less. */ by: number }[] }[]
}
/** What a page shows and what it can do, ready-made. A page that is not listed gets none of its own yet. */
export interface Pages {
  /** What one knows of quests. `chosen` is the quest that is read. */
  journal: {
    data: {
      /** Open ones first, and of those the main ones first. */
      quests: readonly Quest[]
      /** The ID of the quest the player follows, or null. */
      following: string | null
      /** The map can be opened now. */
      canShow: boolean
    }
    orders: {
      /** The way to this quest shows from now on. Null: to none. */
      follow(quest: string | null): void
      /** Opens the map where it goes on. */
      show(quest: string): void
    }
  }
  /** The land from above. <Land> draws it, and moves it with mouse, fingers and controller. */
  map: {
    data: {
      /** The name of the scene. */
      name: string
      floors: readonly string[]
      /** Which of them shows. */
      floor: number
      /** In squares. */
      size: readonly [number, number]
      /** What is on this floor. */
      marks: readonly MapMark[]
      picked: MapMark | null
      /** A place without a name that is picked, if nothing else is. */
      spot: { x: number; y: number } | null
      /** Feet from whoever goes first to what is picked, or null. */
      feet: number | null
    }
    orders: {
      /** Null: nothing. */
      pick(mark: string | null): void
      /** Picks a place on the land, in squares. */
      point(x: number, y: number): void
      turnTo(floor: number): void
      /** The party goes to what is picked, and the book closes. */
      walk(): void
      /** Follows the quest of what is picked, or no longer. */
      follow(): void
    }
  }
  /** What the hero can do, above the bar that takes it. The bar itself belongs to the program. `chosen` is the skill that is looked at. */
  skills: {
    data: {
      /** All of them, or those of one kind, as they belong together. */
      chapters: readonly { title: string; skills: readonly Skill[] }[]
      /** The kinds there are. */
      kinds: readonly { id: string; name: string; glyph: string }[]
      /** Only this kind shows. Null: all. */
      kind: string | null
      /** What is looked at: in the hand, in the bar or in the list. */
      about: FactSheet | null
      /** The skill where the light begins. */
      first: string | null
      /** Something is in the hand. */
      carrying: boolean
      /** The light is on the bar, and the page rests. */
      onBar: boolean
      /** The bar is not as it was in the beginning. */
      changed: boolean
      /** Null: casts no spells. */
      defensive: boolean | null
      dead: boolean
    }
    orders: {
      sort(kind: string | null): void
      /** Takes it in the hand, together with everything that is marked. Lays down what was there. */
      take(key: string): void
      /** Begins to drag it. For onPointerDown. */
      drag(key: string, event: PointerEvent<HTMLElement>): void
      mark(key: string, on?: boolean): void
      /** The bar as it was in the beginning. */
      reset(): void
      done(): void
      castDefensively(on: boolean): void
    }
  }
  /** The slots of the day, and what can go into them. `chosen` is the ID of a spell or a scroll. */
  spells: {
    data: {
      /** Null: the hero prepares nothing, and everything else is empty. */
      book: { id: string; name: string } | null
      books: readonly { id: string; name: string }[]
      /** They write down what they know. Otherwise the whole list is there. */
      written: boolean
      /** No spell was cast today: every change counts at once. */
      fresh: boolean
      /** Why nothing can be changed now, or null. */
      problem: string | null
      /** The highest level first, here and in `levels`. `ready`: can be cast today, or if it is empty, filled today. */
      slots: readonly { level: number; slots: readonly { spell: Pick<Spell, 'id' | 'name' | 'glyph' | 'color'> | null; ready: boolean }[] }[]
      levels: readonly { level: number; spells: readonly Spell[] }[]
      /** Scrolls that can be copied into the book. */
      scrolls: readonly { id: string; name: string; glyph: string; color: string; level: number }[]
      /** Names of spells that are not in the book yet. */
      missing: readonly string[]
      /** What is looked at: `chosen`, or the first one. */
      now: string | null
      about: FactSheet | null
      canUndo: boolean
      /** What came of the last press. `key` tells two of the same apart. */
      said: { text: string; key: number } | null
      /** Everybody in the party who prepares spells, by name. */
      people: readonly string[]
      /** Null: the window with the lists is closed. */
      plans: readonly SpellPlan[] | null
      /** This list gets another name. */
      naming: { plan: number; name: string; longest: number } | null
    }
    orders: {
      openBook(id: string): void
      /** One more of a spell; a cantrip in or out; a scroll into the book. */
      press(id: string): void
      more(spell: string): void
      /** `level`: out of a slot of this level. */
      less(spell: string, level?: number): void
      undo(): void
      openPlans(on: boolean): void
      /** Lays out the spells of everybody. */
      take(plan: number): void
      /** Remembers what lies in the slots now: in the place of a list, or as a new one. */
      keep(plan?: number): void
      /** Asks for another name. */
      name(plan: number): void
      /** Null: as before. */
      rename(name: string | null): void
      remove(plan: number): void
    }
  }
  /** Whom the party has met. */
  bestiary: {
    data: {
      /** As the player has them sorted. One creature may stand in several groups. */
      groups: readonly { title: string; beasts: readonly { id: string; name: string; beaten: number; /** The strongest first. */ versions: readonly Beast[] }[] }[]
      /** What is read, or null: nobody fits. `key` is that of the version. */
      now: { id: string; key: string } | null
      /** The key of the one that stays beside it, or null. */
      beside: string | null
      /** The same, to be shown. Null as well if it is the one that is read. */
      other: Beast | null
      /** How many the party has met at all. */
      met: number
      /** How they are sorted. `direction`: "A to Z" */
      group: string
      order: string
      direction: string
      show: string
    }
    orders: {
      choose(id: string): void
      /** Another version of the same creature. 1: the next weaker one. */
      version(key: string): void
      turnVersion(by: 1 | -1): void
      turnGroup(by: 1 | -1): void
      turnOrder(by: 1 | -1): void
      turnShow(by: 1 | -1): void
      /** Puts this version beside, or away again. */
      pin(key: string): void
      /** The player has read it: it is no longer new. */
      read(key: string): void
    }
  }
  /** Who comes along, and the night. */
  camp: {
    data: {
      /** Those along first. `because`: why they cannot change places, or null. */
      people: readonly (Hero & { because: string | null })[]
      /** Why nobody can change places here and now, or null. */
      noSwap: string | null
      /** Why nobody can sleep here and now, or null. */
      noRest: string | null
      /** There is a camp to go to. */
      canVisit: boolean
      /** The party is in the camp and can go back. */
      visiting: boolean
    }
    orders: {
      /** Brings somebody along, or sends them home. */
      swap(id: string): void
      rest(): void
      /** To the camp, or back from it. */
      visit(on: boolean): void
    }
  }
}
type Unlisted = { data: Readonly<Record<string, never>>; orders: Readonly<Record<string, never>> }
export type PageOf<Id extends string> = Id extends keyof Pages ? Pages[Id] : Unlisted
