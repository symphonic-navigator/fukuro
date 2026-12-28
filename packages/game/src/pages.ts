// What each page of the book gets: data ready to be shown, and orders. Ours get exactly the same as those of a game.
// Games are built on this: fields may be added, but not changed or removed. How a page is handed over: docs/cookbook/hand-a-page-over.md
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
