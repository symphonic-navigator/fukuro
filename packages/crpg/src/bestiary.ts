// The bestiary as data: what the party knows about whom it has met, sorted and grouped. What there is to know and who finds it out is up to the rules, in
// packages/rules/src/lore.ts; nobody writes an entry. Recipe for another group or order: docs/cookbook/sort-the-bestiary.md.
import { ALL_KNOWN, hitChance, knownOf, look, LORE_STEPS, mainWeapon, partyLevel, previewAttack, study, studyOf, whoKnows, type Content, type GameState, type Known, type LoreStep, type Study, type World } from '@fukuro/rules'

export interface BeastPart {
  step: LoreStep
  /** How the party knows it: from this very version, or from another one of the kind. Null: not yet. */
  how: 'own' | 'kin' | null
  /** Names of those it is known from. */
  from: string[]
  /** Who would find it out at the next meeting, and with which die. Null: nobody in the party is trained in it. */
  roll: { who: string; skill: string; die: number } | null
}
/** One creature, at one level. */
export interface BeastPage {
  key: string; study: Study; known: Known; parts: BeastPart[]
  /** How many of the parts are known. */
  count: number
  place: string | null
  /** The higher, the later. */
  last: number
  /** There is something the player has not read yet. */
  fresh: boolean
}
/** A creature with all the versions the party has met, the strongest first. That there are others is not told. */
export interface Beast { id: string; name: string; versions: BeastPage[] }

/** One creature. `standing`: somebody of this kind who is there, with whatever works on them right now. `read`: how far the player has read about whom. */
export function beastPage(w: World, key: string, { standing, read = {} }: { standing?: string | undefined; read?: Readonly<Record<string, number>> } = {}): BeastPage | null {
  const { content } = w
  const here = standing ?? (content.has(key) ? undefined : key)
  if (here === undefined ? false : !w.state.creatures[here]) return null
  const about = here === undefined ? studyOf(content, key) : study(w, here)
  const known = knownOf(w, about)
  const { lore, party } = w.state
  const heroes = party.filter((m) => m.as !== 'reserve' && w.state.creatures[m.creature]).map((m) => m.creature)
  const all = { defence: known.defence, nature: known.nature, attack: known.attack, gifts: known.gifts }
  const parts = LORE_STEPS.map((step, i): BeastPart => {
    const how = known.level > i ? 'own' : all[step] ? 'kin' : null
    return {
      step, how, roll: how ? null : whoKnows(w, heroes, about, i + 1),
      from: how === 'kin' ? content.kin(key).filter((k) => k !== key && (lore[k]?.level ?? 0) > i).map((k) => content.creature(k).name) : [],
    }
  })
  const { place = null, last = 0, level = 0 } = lore[key] ?? {}
  return { key, study: about, known, parts, count: parts.filter((p) => p.how).length, place, last, fresh: lore[key] !== undefined && (read[key] ?? -1) < level }
}
/** What the names of several versions have in common at the end: an Old Ghoul and a Ghoul are Ghouls. If there is nothing, the first one has to do. */
export function nameInCommon(names: readonly string[]): string {
  const words = names.map((name) => name.split(' '))
  const [first = []] = words
  let n = 0
  while (words.every((w) => w.length > n && w.at(-1 - n) === first.at(-1 - n))) n++
  return (n === 0 ? first : first.slice(-n)).join(' ')
}
/** Under which name all versions of a creature stand together. */
export const beastOf = (content: Content, key: string): string => [...content.kin(key)].sort()[0]!
/** Everybody the party has met, or has heard of. */
export const bestiary = (state: GameState, content: Content, read: Readonly<Record<string, number>> = {}): Beast[] => look(state, content, (w) => {
  const kinds = new Map<string, BeastPage[]>()
  for (const key of Object.keys(state.lore)) {
    const page = beastPage(w, key, { read })
    if (page) kinds.set(beastOf(content, key), [...(kinds.get(beastOf(content, key)) ?? []), page])
  }
  return [...kinds].map(([id, pages]) => {
    const versions = pages.sort((a, b) => b.study.challenge - a.study.challenge || a.study.name.localeCompare(b.study.name))
    return { id, name: nameInCommon(versions.map((v) => v.study.name)), versions }
  })
})
export const levelOfParty = (state: GameState, content: Content): number => look(state, content, partyLevel)


// ---- in the fight ----

/** Whoever fights against the party and is still there. */
export const foesOf = (state: GameState, content: Content): string[] => look(state, content, (w) => {
  const { encounter, party } = state
  const hero = party.map((m) => m.creature).find((id) => encounter?.positions[id])
  return encounter && hero !== undefined ? Object.keys(encounter.positions).filter((id) => w.state.creatures[id] && !w.creature(id).dead && !w.isAlly(hero, id)) : []
})
/** How likely they hit each other from where they stand, in percent. Null: it has nothing to strike with. Always shown: not knowing something must not hide what a decision needs. */
export const oddsBetween = (state: GameState, content: Content, hero: string, foe: string): { hits: number; hit: number | null } => look(state, content, (w) => {
  const chance = (attacker: string, target: string) => hitChance(w, previewAttack(w, { attacker, target, slot: { weapon: mainWeapon(w, attacker), label: 'attack', penalty: 0, offHand: false } }), attacker)
  return { hits: chance(hero, foe), hit: study(w, foe).attacks.length > 0 ? chance(foe, hero) : null }
})

// ---- in words ----

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
/** "cold-iron" as the player reads it. */
export const beastWord = (id: string): string => upper(id.replaceAll('-', ' '))
export const challengeWord = (n: number): string => (n >= 1 || n <= 0 ? String(n) : `1/${Math.round(1 / n)}`)
const BLESSED = ['good', 'evil', 'lawful', 'chaotic', 'magic']
/** What works against it, in the words of whoever holds the weapon. */
export const hurtsIt = ({ weak, reductions }: Study): string[] => [...new Set([...weak.map((type) => (type === 'positive' ? 'Positive energy' : beastWord(type))), ...reductions.flatMap((r) => r.bypass.map((by) => (BLESSED.includes(by) ? `${upper(by)} weapons` : beastWord(by))))])]

// ---- sorted ----

const ALONE = ['undead', 'vermin', 'fey']
interface Sorting { /** The level of the party. */ level: number }
/** Ways to put creatures together. One creature may stand in several groups. `order` puts groups in a row that has one; the others follow by name. */
export const BEAST_GROUPS = {
  Kind: { of: ({ versions: [v] }: Beast) => [`${upper(v!.study.type)}${ALONE.includes(v!.study.type) ? '' : 's'}`] },
  'What hurts it': {
    of: ({ versions: [v] }: Beast) => { if (!v!.parts.find((p) => p.step === 'nature')!.how) return ['Not found out yet']; const list = hurtsIt(v!.study); return list.length > 0 ? list : ['Nothing in particular'] },
    last: ['Nothing in particular', 'Not found out yet'],
  },
  'Where first met': { of: ({ versions }: Beast) => [versions.at(-1)!.place ?? 'Nobody remembers'], last: ['Nobody remembers'] },
  Threat: {
    of: ({ versions: [v] }: Beast, { level }: Sorting) => { const { challenge } = v!.study; return [challenge < level - 1 ? 'Weaker than the party' : challenge <= level + 1 ? 'A match for the party' : 'Stronger than the party'] },
    order: ['Weaker than the party', 'A match for the party', 'Stronger than the party'],
  },
  'How well known': { of: ({ versions: [v] }: Beast) => [KNOWN[v!.count]!], order: ['Only seen', 'A little', 'Half', 'Most of it', 'Everything'] },
  'No groups': { of: () => [''] },
} satisfies Record<string, { of: (beast: Beast, sorting: Sorting) => string[]; order?: string[]; last?: string[] }>
const KNOWN = ['Only seen', 'A little', 'Half', 'Most of it', 'Everything']
export const timesBeaten = (beast: Beast): number => beast.versions.reduce((n, v) => n + v.known.beaten, 0)
/** Every order has one direction, the one that helps: the smallest number comes first. */
export const BEAST_ORDERS = {
  Name: { words: 'A to Z', by: () => 0 },
  Challenge: { words: 'strongest first', by: ({ versions: [v] }: Beast) => -v!.study.challenge },
  'Last met': { words: 'latest first', by: ({ versions }: Beast) => -Math.max(...versions.map((v) => v.last)) },
  Beaten: { words: 'most first', by: (beast: Beast) => -timesBeaten(beast) },
  Known: { words: 'most first', by: ({ versions: [v] }: Beast) => -v!.count },
} satisfies Record<string, { words: string; by: (beast: Beast) => number }>
/** Which of them are shown. `news`: those with something new in it, since the book was opened. */
export const BEAST_SHOWS = {
  Everything: () => true,
  'Not all known': ({ versions }: Beast) => versions.some((v) => v.count < ALL_KNOWN),
  News: ({ versions }: Beast, news: ReadonlySet<string>) => versions.some((v) => news.has(v.key)),
} satisfies Record<string, (beast: Beast, news: ReadonlySet<string>) => boolean>
export type BeastGroup = keyof typeof BEAST_GROUPS
export type BeastOrder = keyof typeof BEAST_ORDERS
export type BeastShow = keyof typeof BEAST_SHOWS

export function sortBeasts(beasts: readonly Beast[], { group, order, show, level, news = new Set() }: { group: BeastGroup; order: BeastOrder; show: BeastShow; level: number; news?: ReadonlySet<string> }): { title: string; beasts: Beast[] }[] {
  const { by } = BEAST_ORDERS[order]
  const list = beasts.filter((it) => BEAST_SHOWS[show](it, news)).sort((a, b) => by(a) - by(b) || a.name.localeCompare(b.name))
  const groups = new Map<string, Beast[]>()
  const { of, order: first = [], last = [] }: { of: (beast: Beast, sorting: Sorting) => string[]; order?: string[]; last?: string[] } = BEAST_GROUPS[group]
  for (const beast of list) for (const title of of(beast, { level })) groups.set(title, [...(groups.get(title) ?? []), beast])
  const place = (title: string) => (last.includes(title) ? 1000 + last.indexOf(title) : first.includes(title) ? first.indexOf(title) : 500)
  return [...groups].map(([title, all]) => ({ title, beasts: all })).sort((a, b) => place(a.title) - place(b.title) || a.title.localeCompare(b.title))
}
