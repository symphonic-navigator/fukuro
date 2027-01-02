// Connects the story to the rules: the skills of a hero decide checks, and items of the story lie in their bags.
import { addItem, ALL_KNOWN, answer, award, BAG, catchUp, change, checkKind, checkNames, container, keeperOf, COPPER, equip, execute, followMaster, heroClasses, kindOf, leanOf, leanOfParty, learn, loadGame, look, removeItem, unequip, rest, saveGame, seededDice, setTrap, skillRanks, slotsFor, standingOn, syncFeatures, turnAgainst, whyNot, withOutside, type Command, type RestOptions, type Content, type ContentPack, type Ends, type GameState, type ItemState, type Total, type World } from '@fukuro/rules'
import { chanceOf, checkContent, createStory, nameOf, PRONOUNS, readContent, SettingsSchema, withKnown, type AnyHook, type Problem, type Settings, type Story, type StoryContent } from '@fukuro/story'
import type { CheckRequest, FateName, Host, Holding, Json, OutsideEvent, ParamsOf, Vocabulary } from '@fukuro/story'
import { belongsToParty, STASH } from './goods.ts'
import { earn, overcome } from './experience.ts'
import { leaveBehind } from './loot.ts'
import { activeParty, isFull, joinParty, leaveParty, sleepers } from './party.ts'
import { welcome } from './march.ts'
import { newRun, SETTINGS, type RunSettings, type RunState, type Sent } from './run.ts'
import { helped, helpsWith, totalWithHelp } from './help.ts'
import { pointsLeft, withPoints, type RerollRules } from './points.ts'
import { readPreparations } from './preparing.ts'
import { keepUp } from './upkeep.ts'
import { fetched, isElsewhere, leftThere, sendElsewhere, setElsewhere, showElsewhere, TOLD } from './elsewhere.ts'
import { around } from './script-game.ts'
import { arm, placeFor } from './wear.ts'
import type { TrapState } from './traps.ts'
import { SET_STATES, STANCES, type Faction, type ObjectState, type Stance } from './scene.ts'

/** The running game: the rules, what only the story asks for, and who stands where. Plain data, and one save. */
export interface StoryWorld extends RunState {
  game: GameState
  /** Character of the story → creature of the rules. Whoever has none can talk, but has no sheet. */
  creatures: Record<string, string>
  /** Characters of the story who are on the spot, without the party. */
  here: string[]
}
export const storyWorld = (game: GameState, more: Partial<Omit<StoryWorld, 'game'>> = {}): StoryWorld => ({ creatures: {}, here: [], ...newRun(), ...more, game })

/** What the story calls a creature. Heroes that it does not know go by the ID of their sheet. */
export const characterOf = (world: StoryWorld, creature: string): string => Object.keys(world.creatures).find((c) => world.creatures[c] === creature) ?? creature

/** Whoever has turned against the party stands there on their own from now on, whatever it was that has lost them. */
export function withLost(world: StoryWorld): StoryWorld {
  const { party, creatures } = world.game
  const lost = Object.entries(world.creatures).filter(([character, id]) => creatures[id]?.lost && !creatures[id].dead && world.places[id] && !world.here.includes(character) && !party.some((m) => m.creature === id))
  return lost.length === 0 ? world : { ...world, here: [...world.here, ...lost.map(([character]) => character)] }
}

/** A companion that is alive again is with its master, not where it fell. The next picture gives it a place there. */
function withReturned(before: StoryWorld, world: StoryWorld): StoryWorld {
  const back = Object.values(world.game.creatures).filter((c) => c.link && !c.dead && before.game.creatures[c.id]?.dead && world.places[c.id]).map((c) => c.id)
  return back.length === 0 ? world : { ...world, places: Object.fromEntries(Object.entries(world.places).filter(([id]) => !back.includes(id))) }
}

/** Whether a character is in this scene right now, in the party or not. */
const isPresent = (world: StoryWorld, character: string, creature: string): boolean =>
  world.here.includes(character) || (world.game.party.some((m) => m.creature === creature && m.as !== 'reserve') && !isElsewhere(world, creature))

/** Words of a game on top of what the rules know. "who" is a creature. */
export interface StoryWords {
  facts?: Record<string, Vocabulary['facts'][string] & { read(w: World, who: string): Json }>
  effects?: Record<string, { params: ParamsOf; doc?: string; tells?: string; changes?: 'nothing' | 'party' | 'world' | string[]; run(w: World, params: Record<string, Json>, who: string | null): void }>
  actions?: Vocabulary['actions']
  events?: Vocabulary['events']
  interactions?: string[]
  /** The movements figures know, so that a typo in "gesture" is found. */
  gestures?: string[]
  /** The faces that lines may name with "mood". */
  moods?: string[]
  /** The word of the game about every night, for each creature. "before" can change what the night gives back. */
  night?: Pick<RestOptions, 'before' | 'after'>
}
/** What the settings of a story say about nights and the party. */
export interface HouseRules { night: 'all' | 'rulebook'; party: number | null; /** Whether the party helps with rolls in conversations. */ help?: boolean; /** Points for another roll. Null: there are none. */ rerolls?: RerollRules | null; prepare?: RunSettings['prepare'] }
export const HOUSE_RULES: HouseRules = { night: 'all', party: 6 }
export function houseRulesOf(definitions: readonly { data: unknown }[]): HouseRules {
  const settings = definitions.map((d) => d.data as Record<string, unknown> | null).find((d) => d?.['id'] === 'settings')
  const size = settings?.['party-size']
  const read = SettingsSchema.pick({ rerolls: true, preparations: true }).safeParse({ rerolls: settings?.['rerolls'], preparations: settings?.['preparations'] })
  return {
    night: settings?.['night'] === 'rulebook' ? 'rulebook' : 'all', party: size === 'any' ? null : typeof size === 'number' ? size : HOUSE_RULES.party,
    ...(settings?.['help-with-rolls'] === true ? { help: true } : {}), ...(read.success && read.data.rerolls !== 'none' ? { rerolls: read.data.rerolls } : {}), ...(read.success ? { prepare: prepareOf(read.data) } : {}),
  }
}
const prepareOf = (s: Pick<Settings, 'preparations'>): RunSettings['prepare'] => ({ open: s.preparations.open, always: s.preparations['all-the-time'], time: s.preparations['takes-time'], nights: s.preparations['after-a-night'], long: s.preparations['until-night'], first: s.preparations['begins-with'] })
/** The action a game means with "first-aid". */
const aidOf = (said: string): string | null => (said === 'none' ? null : said === 'rulebook' ? SETTINGS.aid : said)
/** What is wrong with the first aid a game or a level names, or null. */
export function aidFault(content: Content, said: unknown): string | null {
  if (typeof said !== 'string' || said === 'rulebook' || said === 'none') return null
  if (!content.has(said)) return `there is no action "${said}"`
  return content.action(said).aid ? null : `${said} has no "aid", see docs/cookbook/help-the-dying.md`
}
/** What is wrong with the rations a game or a level names, or null. */
export const rationFault = (content: Content, said: unknown): string | null => (typeof said !== 'string' || said === 'none' || content.has(said) ? null : `there is no item "${said}"`)
/** The settings of a story, as those who walk and fight ask for them. */
export const runSettingsOf = (s: Settings): RunSettings => ({
  sight: s.sight, backs: s.backs, sure: s['time-to-notice'], sighting: s['stop-for-enemies'], ...s.noise, ambush: s.ambush, calm: s.calm, leftBehind: s['left-behind'], falling: s.falling, goOn: s['ended-turns'] === 'can-go-on', foesDie: s['enemies-falling'] === 'dies', noticing: s.noticing, tries: s.tries, throughDoors: s['noticing-through-doors'], aid: aidOf(s['first-aid']), cleverness: s.cleverness, tricks: s.tricks, reinforcements: s.reinforcements, karmic: s['karmic-dice'],
  odds: { rolls: s['enemy-rolls'], toughness: s['enemy-hit-points'], damage: s['damage-to-party'], criticals: s['critical-hits'] }, held: s.held, careful: s.careful, rest: s.rest, swap: s.swap, rations: s.rations === 'none' ? null : s.rations, nights: s.nights as RunSettings['nights'], sets: s['weapon-sets'],
  reading: s['mind-reading'], places: s['show-places'], together: s['shared-initiative'], breakage: s.breakage, party: s['party-size'] === 'any' ? null : s['party-size'],
  prepare: prepareOf(s),
})

/** The sides of the rules: enemies in a fight are those of another one. */
const HEROES = 'heroes'
const FOES = 'monsters'
const OTHERS = 'bystanders'
const ROUND = 6
/** The hours of a whole night. */
export const NIGHT = 8
/** What it is like to have lost oneself. */
const BERSERK = 'feature.berserk'

const bare = (id: string) => id.slice(id.indexOf('.') + 1)
/** Each leaning is a fact by its own name, such as good-and-evil. */
const LEANINGS = (content: Content): NonNullable<StoryWords['facts']> => Object.fromEntries(content.leanings.flatMap((l) => [
  [bare(l.id), { kind: 'number' as const, doc: `${l.name}: from ${l.min} (${l.low.name}) to ${l.max} (${l.high.name}).`, read: (w: World, who: string) => leanOf(w.creature(who), l).value }],
  [`party-${bare(l.id)}`, { kind: 'number' as const, doc: `${l.name}: the average of the party.`, from: [bare(l.id)], read: (w: World) => leanOfParty(w, l.id) }],
]))
const FACTS = (content: Content): NonNullable<StoryWords['facts']> => ({
  ...LEANINGS(content),
  leaning: { kind: 'set', values: content.leanings.flatMap((l) => l.steps.map((s) => s.id)), from: content.leanings.map((l) => bare(l.id)), doc: 'The steps of leanings somebody stands on.', read: (w, who) => content.leanings.flatMap((l) => standingOn(w.creature(who), l).map((s) => s.id)) },
  level: { kind: 'number', doc: 'Character level, or hit dice.', read: (w, who) => w.stat(who, 'level').total },
  class: { kind: 'set', values: [...heroClasses(content), ...content.ofKind('archetype')].map((d) => bare(d.id)), doc: 'Classes and archetypes.', read: (w, who) => w.creature(who).progressions.flatMap((p) => (kindOf(p.id) === 'class' ? [bare(p.id), ...p.archetypes.map(bare)] : [])) },
  trained: { kind: 'set', values: content.ofKind('skill').map((d) => bare(d.id)), doc: 'Skills with at least one rank. Some can only be used with training.', read: (w, who) => content.ofKind('skill').filter((s) => skillRanks(w, who, s.id) > 0).map((s) => bare(s.id)) },
  path: { kind: 'set', values: content.ofKind('path').map((d) => bare(d.id)), doc: 'Mythic paths.', read: (w, who) => w.creature(who).progressions.filter((p) => kindOf(p.id) === 'path').map((p) => bare(p.id)) },
  ancestry: { kind: 'text', values: content.ofKind('ancestry').map((d) => bare(d.id)), doc: 'Such as dwarf.', read: (w, who) => { const { ancestry } = w.creature(who); return ancestry === null ? null : bare(ancestry) } },
  background: { kind: 'text', values: content.ofKind('background').map((d) => bare(d.id)), doc: 'What somebody did before the game began, such as fisher.', read: (w, who) => { const { background } = w.creature(who); return background === undefined ? null : bare(background) } },
  alignment: { kind: 'text', values: ['LG', 'NG', 'CG', 'LN', 'N', 'CN', 'LE', 'NE', 'CE'], doc: 'In letters, such as LG.', from: content.leanings.filter((l) => l.alignment.length > 0).map((l) => bare(l.id)), read: (w, who) => w.creature(who).alignment },
  pronoun: { kind: 'text', values: [...PRONOUNS], doc: 'What texts call them: she, he or they.', read: (w, who) => w.creature(who).pronoun ?? 'they' },
  lost: { kind: 'flag', doc: 'Has lost themselves and turned against the party, by a story or by the rules. Never true for the main character.', read: (w, who) => w.creature(who).lost === true },
  type: { kind: 'text', doc: 'What kind of creature, such as humanoid or undead.', read: (w, who) => w.creature(who).type },
  'party-size': { kind: 'number', company: true, doc: 'How many heroes travel together, whoever talks. Those at home do not count, nor do animals and whatever was summoned.', read: (w) => w.state.party.filter((m) => m.as !== 'reserve' && !w.state.creatures[m.creature]?.link).length },
  hurt: { kind: 'number', doc: 'How many hit points somebody lacks right now. 0 is unhurt.', read: (w, who) => w.creature(who).damage },
  money: { kind: 'number', doc: 'What the party has, in gold pieces. The same for everybody in it.', read: (w) => (w.state.containers[BAG]?.money ?? 0) / COPPER },
  wears: { kind: 'set', values: content.ofKind('item').filter((d) => d.slot).map((d) => bare(d.id)), doc: 'What somebody has on right now, weapons in their hands included.', read: (w, who) => w.worn(who).map((i) => bare(i.base)) },
  feature: { kind: 'set', values: content.ofKind('feature').map((d) => bare(d.id)), doc: 'Feats, class features, spells at work and conditions.', read: (w, who) => content.ofKind('feature').filter((f) => w.has(who, f.id)).map((f) => bare(f.id)) },
})
const EFFECTS = (night: () => RestOptions): NonNullable<StoryWords['effects']> => ({
  'advance-clock': {
    params: { 'days?': 'number', 'hours?': 'number', 'minutes?': 'number', 'seconds?': 'number' }, doc: 'Time passes, and what lasts only for a while ends.',
    run(w, p) {
      const n = (key: string) => Number(p[key] ?? 0)
      const rounds = Math.ceil((n('days') * 86400 + n('hours') * 3600 + n('minutes') * 60 + n('seconds')) / ROUND)
      w.state.clock += rounds
      w.countDown(rounds, () => true)
      w.removeWhere((ends) => ends.on === 'clock' && ends.at <= w.state.clock, 'over')
    },
  },
  earn: { params: { gold: 'number' }, doc: 'The party gets money.', run: (w, p) => { container(w, BAG).money += Math.max(0, Math.round(Number(p['gold']) * COPPER)) } },
  pay: {
    params: { gold: 'number' }, doc: 'The party pays. Ask with { fact: money, of: main, at-least: … } first: it never pays more than it has.',
    run(w, p) { const bag = container(w, BAG); bag.money = Math.max(0, bag.money - Math.max(0, Math.round(Number(p['gold']) * COPPER))) },
  },
  experience: {
    params: { 'fights?': 'number', 'each?': 'number' }, doc: 'The party gets experience. "fights": as much as for so many fights that fit it, such as 0.5. "each": so many points for every hero.',
    run: (w, p) => award(w, { reason: 'story', fights: Number(p['fights'] ?? 0), each: Number(p['each'] ?? 0) }),
  },
  rest: { params: { 'hungry?': 'any', 'hours?': 'number', 'words?': 'text' }, doc: 'The party sleeps for eight hours, those at home too. "hours": somebody wakes them after so many, and they get back only as much as those are worth. One night heals everything, if nothing says otherwise, and it costs no rations. "hungry" is for the game: the creatures that get nothing back. "words" is what the player reads before "The party is rested".', tells: 'rested', run: (w, p) => rest(w, sleepers(w.state), { ...night(), hours: Math.max(1, Math.min(NIGHT, Number(p['hours'] ?? NIGHT))), of: NIGHT, hungry: Array.isArray(p['hungry']) ? p['hungry'].map(String) : [] }) },
  renew: { params: { 'words?': 'text' }, doc: 'Everything a night gives, at once and for everybody who comes along: hit points, spells, uses, and no more injuries. No time passes, and nobody has slept: a blessing, a spring, a miracle. "words" says which, such as "The blessing of the spring": the player reads it before "The party is rested".', tells: 'renewed', run: (w) => rest(w, activeParty(w.state), { ...night(), heals: 'all', hours: 0 }) },
})

type Ask = Command & { actor: string; target?: string; tags: string[]; skill: string }
/** The bonus of a check before it is rolled. */
export function numbersOf(ask: Command, game: GameState, content: Content): Total {
  const { actor, target, tags, skill: name } = ask as Ask
  const kind = checkKind(content, name)!
  return look(game, content, (w) => w.stat(actor, kind.id, { tags: [...kind.tags, ...tags], ...(target === undefined ? {} : { target }) }))
}
const creatureIn = (world: StoryWorld, character: string): string | undefined => world.creatures[character] ?? (world.game.creatures[character] ? character : undefined)
export const commandOf = (world: StoryWorld, check: Pick<CheckRequest, 'skill' | 'dc' | 'tags' | 'roller' | 'against'>): Command => {
  const target = check.against === null ? undefined : creatureIn(world, check.against)
  return { type: 'check', actor: creatureIn(world, check.roller) ?? check.roller, skill: check.skill, dc: check.dc, tags: [...new Set(['dialogue', ...check.tags])], ...(target === undefined ? {} : { target }) }
}
/** The names of all skills and bare abilities by their own tags, such as "knowledge" or "ability-check". */
export function kindsOfSkills(content: Content): Record<string, string[]> {
  const kinds: Record<string, string[]> = {}
  for (const name of checkNames(content)) for (const tag of checkKind(content, name)!.tags) if (!/^skill(\.|$)|^ability-check\./.test(tag)) (kinds[tag] ??= []).push(name)
  return kinds
}
/** What the bonus of a check is made of, for whoever wants to show it. */
export const partsOfCheck = (world: StoryWorld, content: Content, check: Pick<CheckRequest, 'skill' | 'dc' | 'tags' | 'roller' | 'against'>): Total => numbersOf(commandOf(world, check), world.game, content)

/** `house`: as a function it is asked whenever it matters, so that the player can choose another level in the middle of the game. */
export function storyHost(content: Content, words: StoryWords = {}, said: HouseRules | (() => HouseRules) = HOUSE_RULES): Host<StoryWorld> {
  const house = typeof said === 'function' ? said : () => said
  const facts = { ...FACTS(content), ...words.facts }
  const learned = new WeakMap<GameState, Map<string, Json>>()
  const held = new WeakMap<GameState, Holding[]>()
  const effects = { ...EFFECTS(() => ({ heals: house().night, ...words.night })), ...words.effects }
  const edit = (world: StoryWorld, run: (w: World) => void): StoryWorld => ({ ...world, game: change(world.game, content, run).state })
  const creatureOf = creatureIn
  /** The scene and the key of something in it: "gate" is here, "mill/gate" somewhere else. */
  const named = (world: StoryWorld, name: string): [string | null, string] => (name.includes('/') ? name.split('/', 2) as [string, string] : [world.scene, name])
  const party = (world: StoryWorld) => {
    const { party: members, creatures } = world.game
    const living = members.filter((m) => creatures[m.creature] && !creatures[m.creature]!.dead)
    // Whoever waits in another scene is of the party, but not here.
    const names = (reserve: boolean) => living.filter((m) => (m.as === 'reserve' || isElsewhere(world, m.creature)) === reserve).map((m) => characterOf(world, m.creature))
    const present = names(false)
    return { main: present[0] ?? (members[0] ? characterOf(world, members[0].creature) : ''), present, reserve: names(true) }
  }
  /** Items of the party with this base, in the order in which they are given away. */
  const owned = (world: StoryWorld): { item: ItemState; where: Holding['where'] }[] => {
    const role = new Map(world.game.party.map((m) => [m.creature, m.as]))
    const order = ['carried', 'stored', 'equipped']
    return Object.values(world.game.items).flatMap((item): { item: ItemState; where: Holding['where'] }[] => {
      if (!belongsToParty(world.game, item)) return []
      const { where } = item
      if (where.at === 'in') return [{ item, where: where.container === STASH ? 'stored' : 'carried' }]
      return [{ item, where: 'creature' in where && role.get(where.creature) === 'reserve' ? 'stored' : 'equipped' }]
      // What nobody has ready in a weapon set goes first.
    }).sort((a, b) => order.indexOf(a.where) - order.indexOf(b.where) || Number(keeperOf(world.game, a.item.id) !== null) - Number(keeperOf(world.game, b.item.id) !== null))
  }
  const without = (list: string[], character: string) => list.filter((c) => c !== character)
  const docs = <T extends object>(all: Record<string, T>, ...keep: string[]) => Object.fromEntries(Object.entries(all).map(([name, word]) => [name, Object.fromEntries(Object.entries(word).filter(([key]) => keep.includes(key)))]))

  const host: Host<StoryWorld> = {
    vocabulary: {
      skills: checkNames(content),
      kinds: kindsOfSkills(content),
      facts: docs(facts, 'kind', 'values', 'doc', 'from', 'company') as Vocabulary['facts'],
      effects: {
        ...(docs(effects, 'params', 'doc', 'tells', 'changes') as Vocabulary['effects']),
        join: { changes: 'party', params: { character: 'character' }, doc: 'Somebody joins the party and walks with it from the first step, also if it has split up. If it is full, they wait at home.' },
        'send-home': { params: { who: 'character' }, doc: 'A companion stays at home from now on, in the reserve. The last one cannot.', tells: 'stays-home' },
        'bring-along': { params: { who: 'character' }, doc: 'A companion from the reserve comes along, even if the party is full.', tells: 'comes-along' },
        ...(content.leanings.length === 0 ? {} : { lean: {
          params: { ...Object.fromEntries(content.leanings.map((l) => [`${bare(l.id)}?`, 'number' as const])), 'character?': 'character' as const, 'party?': 'flag' as const },
          doc: `Somebody leans more to one side: ${content.leanings.map((l) => `"${bare(l.id)}" below 0 is towards ${l.low.name}, above towards ${l.high.name}`).join('; ')}. Without a character it is whoever talks, or the main character. "party: true" is everybody.`,
        } }),
        bestow: { changes: ['feature'], params: { feature: 'any', 'character?': 'character', 'hours?': 'number', 'minutes?': 'number', 'until-rest?': 'flag' }, doc: 'Something takes hold of somebody: a blessing, a curse, light that goes with them. "feature" is its id in the rules, such as feature.bless. It lasts for "hours" and "minutes" together, or until the next night, or for good if nothing is said. A feature with "brings" brings its companion along at once. Without a character it is whoever talks, or the main character. Given again it begins anew.' },
        heal: { changes: ['hurt', 'feature'], tells: 'healed', params: { dice: 'text', 'character?': 'character', 'party?': 'flag', 'once?': 'any', 'hours?': 'number' }, doc: 'Somebody gets hit points back: "dice" says how many, such as 2d8 or 1d8+1, rolled for each of them. Without a character it is whoever talks, or the main character. "party: true" is everybody who comes along. Whoever is unhurt gets nothing. "once" is the id of a feature that marks whom it has healed, for "hours", or until the next night: whoever has it gets nothing more. The player reads how much everybody got.' },
        wound: { changes: ['hurt'], params: { points: 'number', 'character?': 'character', 'party?': 'flag' }, doc: 'Somebody loses hit points: a fall, cold water, a slap. Nobody falls by it, the last hit point stays. Without a character it is whoever talks, or the main character. "party: true" is everybody who comes along.' },
        equip: { changes: ['wears'], params: { item: 'item', 'character?': 'character' }, doc: 'Somebody of the party takes a thing that the party has and puts it on: out of the bag, from the chest at home, or from whoever wears it, in this order. What was in its place goes into the bag. If the party does not have it, or it does not fit them, nothing happens. { fact: wears } says how it came out. Without a character it is whoever talks, or the main character.' },
        arm: { changes: ['wears'], params: { 'character?': 'character' }, doc: 'Somebody of the party who has a hand free takes a weapon and a shield out of the bag, the best of each that they are trained with. What they hold already stays, and what others wear or have in a weapon set does too. With nothing fitting in the bag nothing happens. Without a character it is whoever talks, or the main character.' },
        part: { params: { character: 'character' }, doc: 'Somebody leaves the party, but stays where they are.' },
        lose: { params: { character: 'character', 'berserk?': 'flag' }, doc: 'A companion is lost for good and turns against the party, with all they wear. They strike at whoever is closest; with "berserk: false" they fight with a clear head, on the side of the enemies. The main character is never lost. "join" brings somebody back.' },
        arrive: { changes: 'nothing', params: { character: 'character', 'in?': 'any' }, doc: 'Somebody comes to where the party is. With "in", the name of the file of another scene, they go there instead, and the party finds them at their place, whether it has been there or not.' },
        // These four only move somebody who is here already. So not "nothing": that means whoever they name can come or go, and the proof would follow them.
        'go-to': {
          changes: [], params: { character: 'character', to: 'any', 'facing?': 'number', 'exactly?': 'flag', 'walks?': 'flag' },
          doc: 'Somebody who is here stands somewhere else in this scene from now on. "to" is party, for a place beside whoever leads it, home, for their own place in the scene, the key of a spot, an object or a passage, a place in squares such as [16.5, 12.5], or a character: then they are shoulder to shoulder, at the left hand of that one. "facing" is where they look, in degrees: 0 toward greater y, 90 toward greater x. With "exactly" whoever stands there makes room. They are there at once: a sequence can show the way with stage.walk(). With "walks", and only to home, they go there on their own feet.',
        },
        gather: { changes: [], params: { to: 'any', 'toward?': 'any' }, doc: 'The party stands around a place from now on, such as at the side of a stage, where it is not in the way of the camera. Whoever stays in a movement is left alone. "to" is the key of a spot, an object or a passage, a place in squares, or a character. "toward" is what they look at, named in the same way.' },
        'stay-in': { changes: [], params: { character: 'character', movement: 'text' }, doc: 'Somebody who is here does a movement and stays in it, such as sitting on the ground, until they walk, fight or "get-up". The movement says with its marks "stays" and "rises" between which moments they stay.' },
        'get-up': { changes: [], params: { character: 'character' }, doc: 'Somebody does the rest of the movement they stay in, and is on their feet again.' },
        'set-object': { changes: 'nothing', params: { object: 'any', to: 'any' }, doc: 'A door, trapdoor or lever of the scene gets another state: open, closed, locked, up or down. A trap: armed, disarmed or sprung, without anything happening to anybody. One of another scene is called by its file and its key, such as mill/gate.' },
        'show-secret': { changes: 'nothing', params: { secret: 'any' }, doc: 'A hidden thing of the scene is known from now on, without a roll: somebody has told of it, or the time for it has come. A chest hidden behind it is there. A trap is called by its own key. One of another scene is called by its file and its key, such as mill/loose-board.' },
        overcome: { params: { character: 'character', 'times?': 'number' }, doc: 'The party has got the better of somebody without a fight. It is worth as much experience as beating them, and only once. "times": as if there were so many of them.' },
        'set-stance': { params: { faction: 'any', to: 'any' }, doc: 'What a faction thinks of the party from now on: ally, neutral, foe or extreme.' },
        'begin-act': { changes: 'nothing', params: { act: 'act' }, doc: 'Another act of the story begins, one of the setting "acts". What the party finds to read from now on stands under it in the library. What is given in the same step as well.' },
        'set-interface': { changes: 'nothing', params: { to: 'any' }, doc: 'The interface gets another look, for good: the lamp flickers, and the frames are others when it burns again. "to" is the name of a look: driftwood, wire-and-thorns, or one from the folder "interface" of the game. With the setting "told-interface: at-home" it shows only where it belongs, until a hero has a mythic tier.' },
        'set-preparations': { changes: 'nothing', params: { open: 'flag' }, doc: 'From now on the party can cast its lasting spells on everybody with one press, by a plan of the player, or no longer. The chapter "Preparations" comes into the book, or leaves it.' },
        'reroll-point': { changes: 'nothing', params: { 'count?': 'number', 'character?': 'character' }, doc: 'Somebody gets a point for another roll, or so many, if the game has them: see the setting "rerolls". Without a character it is whoever talks, or the main character. Where the party shares them it does not matter who.' },
        'tell-of': { params: { creature: 'any', 'parts?': 'number' }, doc: 'The party learns about a creature without a roll: from a book, or from somebody who has met one. "creature" is its id in the rules, such as creature.ghoul. "parts": how much of it is known afterwards, from 1 to 4 (defence, nature, attacks, abilities). Without it everything.' },
        'leave-behind': { changes: 'nothing', tells: 'left-behind', params: { character: 'character' }, doc: 'What somebody wears and carries, and their money, lies where they stand from now on, and the party finds it as after a victory: by itself, if the setting "loot" says so. For whoever is beaten without a fight. Whoever has nothing leaves nothing. Where nobody stands anywhere, as in a playthrough, the party has it at once.' },
        'walk-off': { changes: 'nothing', params: { character: 'character' }, doc: 'Somebody goes away, and can come back.' },
        'stay-awake': { changes: 'nothing', params: {}, doc: 'The rest that has just begun is over before anybody has slept: a raid, a noise in the dark. Afterwards it does nothing.' },
        travel: { changes: 'nothing', params: { to: 'any', 'arrive?': 'any', 'anyway?': 'flag' }, doc: 'The party goes to another scene, as soon as nobody talks any more. Before that the player is asked if a quest would fail by it, or if a preflight wants it; "anyway: true" leaves them no choice, as when they are carried off. "to" is the name of its file, "arrive" the key of a passage, a spot or a camp over there. Without it they arrive at the passage that leads back.' },
      },
      actions: { fight: { params: { against: 'any' }, outcomes: ['won', 'lost', 'fled', 'parted'], otherwise: { fled: 'lost', parted: 'lost' }, doc: 'A fight. Fled: the party got away. Parted: the two sides lost sight of each other, or somebody ended it. Both count as lost if nothing is said about them.' }, trade: { params: { merchant: 'merchant' }, outcomes: ['done'], doc: 'The shop of a merchant opens.' },
        retrain: { params: { 'who?': 'character', 'gold?': 'number', 'everything?': 'flag', 'peoples?': 'any', 'new-gear?': 'flag' }, outcomes: ['done', 'left'], otherwise: { left: 'done' }, doc: 'Somebody learns everything anew: scores, class, feats, skills and spells, from level 1. Without "who" it is whoever talks. The party pays "gold" once it is done. With "everything: true" the main character can also become somebody else: name, portrait, species, traits, sex, looks, background and alignment. "peoples" names the species there are, such as [human, elf]; without it those of "chosen" in the scene. Companions stay who they are. With "new-gear: true" they get what their new class begins with, and what they wore and held is gone: for somebody who has just joined. Left: they would rather stay as they are, or could not pay.' }, ...words.actions },
      events: { object: { params: { object: 'any', state: 'any' }, doc: 'A door, trapdoor or lever of the scene has a new state. A trap: "disarmed" when somebody has made it harmless, "sprung" when it has gone off.' },
        'used-item': { params: { object: 'any', item: 'item', gone: 'flag' }, doc: 'Somebody of the party has used an item on the thing it belongs to: a key in its lock, a ruby in the eye of a statue. "gone": it was used up by that.' },
        reborn: { params: { from: 'text', to: 'text', 'was?': 'text' }, doc: 'The main character has learned everything anew and is of another species now. "from" and "to" are species, such as human. "was" is the pronoun from before.' },
        bought: { params: { merchant: 'merchant', item: 'item', count: 'number', gold: 'number' }, doc: 'The party has bought something. "gold" is what it paid for all of it.' },
        sold: { params: { merchant: 'merchant', item: 'item', count: 'number', gold: 'number' }, doc: 'The party has sold something.' },
        'left-behind': { params: { character: 'character' }, doc: 'Somebody has left behind what they had, by the effect "leave-behind".' },
        'has-read': { params: { item: 'item' }, doc: 'The player has opened a note, a letter or a diary for the first time. What the story makes of it waits until the page is closed.' },
        looted: { params: { who: 'text' }, doc: 'The party has searched somebody who has fallen: a character, or a creature of the rules.' },
        'puts-on': { params: { who: 'text', item: 'item' }, doc: 'The player has put something on somebody of the party, or into their hands. The story hears of it once the page is closed, and only of what is different then: trying on and taking off again is nothing. "who" is a character, or a creature of the rules.' },
        'takes-off': { params: { who: 'text', item: 'item' }, doc: 'The player has taken something off somebody of the party. Heard like "puts-on".' },
        'rest-begins': { params: { kind: 'text', 'camp?': 'any' }, doc: 'The party sits down to rest, and has not slept yet. A dialogue that a reaction starts now comes before the sleep. "kind" is night. "camp" is the one of the scene, if it is at one.' },
        rested: { params: { 'kind?': 'text', 'camp?': 'any', 'words?': 'text' }, doc: 'The party has slept for eight hours. "kind" is night, or missing if the story itself has ordered the sleep. "camp" is the one of the scene, if it was at one.' },
        healed: { params: { dice: 'text', 'character?': 'character', 'party?': 'flag', 'once?': 'any', 'hours?': 'number' }, doc: 'The story has given somebody hit points back. If nobody was hurt, it happens all the same.' },
        raided: { params: { hours: 'number', 'camp?': 'any' }, doc: 'Somebody has torn the party from its sleep, and a fight begins. "hours": so long it has slept. "camp" is the one of the scene, if it was at one. "rested" does not happen in such a night.' },
        renewed: { params: { 'words?': 'text' }, doc: 'The story has given the party everything a night gives, without a night.' },
        'comes-along': { params: { who: 'text' }, doc: 'Somebody from the reserve comes along from now on: a character, or a creature of the rules.' },
        'stays-home': { params: { who: 'text' }, doc: 'Somebody stays at home from now on.' },
        passed: { params: { trigger: 'any', who: 'text', 'sneaking?': 'flag' }, doc: 'The party has come into a trigger, one of the marked areas of the scene. "trigger" is its key, "who" the one of the party who came in first. "sneaking": they came on tiptoe, and so did all who go with them.' },
        travelled: { params: { to: 'any', 'from?': 'any' }, doc: 'The party has come to another scene, called by the name of its file.' },
        ...words.events,
      },
      goods: { name: 'text', enhancement: 'number', masterwork: 'flag', properties: 'any' },
      ...(words.gestures ? { gestures: words.gestures } : {}), ...(words.moods ? { moods: words.moods } : {}),
      interactions: ['rest', 'swap', 'travel', ...(words.interactions ?? [])],
      asks: ['rest', 'swap', 'travel'],
    },
    party,
    helpers(world) {
      const { creatures } = world.game
      const here = party(world).present.map((c) => creatureOf(world, c))
      const pets = Object.values(creatures).filter((c) => c.link?.as === 'pet' && !c.dead && here.includes(c.link.to))
      return pets.length === 0 ? [] : look(world.game, content, (w) => pets.filter((c) => w.isUp(c.id) && w.rule(c.id, 'rolls-along')).map((c) => characterOf(world, c.id)))
    },
    // Those at home can be met where they stand.
    here: (world) => { const { present, reserve } = party(world); return [...world.here, ...present, ...reserve.filter((c) => world.places[creatureOf(world, c) ?? ''])] },
    fact(world, name, character) {
      const creature = creatureOf(world, character)
      const fact = facts[name]
      if (creature === undefined || !fact || !world.game.creatures[creature]) return null
      // Reactions ask after every step of a story, and the game is a new object as soon as anything in it changes.
      const known = learned.get(world.game) ?? new Map<string, Json>()
      learned.set(world.game, known)
      const key = `${name} ${creature}`
      if (!known.has(key)) known.set(key, look(world.game, content, (w) => fact.read(w, creature)))
      return known.get(key)!
    },
    person(world, character) {
      const creature = world.game.creatures[creatureOf(world, character) ?? '']
      return creature ? { name: creature.name, ...(creature.pronoun ? { pronoun: creature.pronoun } : {}) } : {}
    },
    holdings(world) {
      // Every condition about an item asks for them, and the game is a new object as soon as anything in it changes.
      const known = held.get(world.game)
      if (known) return known
      const counted = new Map<string, Holding>()
      const add = (item: string, where: Holding['where'], count: number) => {
        const known = counted.get(`${where} ${item}`)
        if (known) known.count += count
        else counted.set(`${where} ${item}`, { item, count, where })
      }
      for (const { item, where } of owned(world)) add(item.base, where, 1)
      const all = [...counted.values()]
      held.set(world.game, all)
      return all
    },
    give(world, item, count, where = 'carried') {
      const creature = creatureOf(world, party(world).main)
      return edit(world, (w) => {
        // A story always finds room for what it gives.
        for (let i = 0; i < count; i++) {
          container(w, where === 'stored' ? STASH : BAG)
          const id = addItem(w, { item }, { at: 'in', container: where === 'stored' ? STASH : BAG })
          const slot = where === 'equipped' && creature !== undefined ? slotsFor(w, id)[0] : undefined
          if (slot) equip(w, creature!, id, slot)
        }
      })
    },
    take: (world, item, count) => edit(world, (w) => owned(world).filter((o) => o.item.base === item).slice(0, count).forEach((o) => removeItem(w, o.item.id))),
    clock: (world) => world.game.clock * ROUND,
    apply(world, effect, who) {
      const own = effects[effect.do]
      if (own) return withLost(withReturned(world, edit(world, (w) => own.run(w, effect.with, who === null ? null : (creatureOf(world, who) ?? null)))))
      const character = String(effect.with['character'] ?? effect.with['who'] ?? who)
      const creature = creatureOf(world, character)
      // Whoever has just come along walks with the others from the first step.
      const active = (one: StoryWorld): boolean => one.game.party.some((m) => m.creature === creature && m.as !== 'reserve')
      const withThem = (next: StoryWorld): StoryWorld => (creature !== undefined && active(next) && !active(world) ? welcome(next, content, creature) : next)
      switch (effect.do) {
        case 'join':
          if (creature === undefined) throw new Error(`${character} cannot join: nobody has said which creature of the rules they are.`)
          return withThem(edit({ ...fetched(world, character, creature), here: without(world.here, character) }, (w) => { joinParty(w, creature, isFull(w.state, house().party) ? 'reserve' : 'active'); catchUp(w, creature); w.creature(creature).side = HEROES; w.creature(creature).controller = 'player'; followMaster(w, creature); w.touch() }))
        case 'send-home':
        case 'bring-along': {
          const as = effect.do === 'send-home' ? 'reserve' : 'active'
          const last = as === 'reserve' && party(world).present.every((c) => c === character)
          if (creature === undefined || last || !world.game.party.some((m) => m.creature === creature)) return world
          return withThem(edit(fetched(world, character, creature), (w) => joinParty(w, creature, as)))
        }
        case 'lean': {
          const { present, main } = party(world)
          const named = effect.with['party'] === true ? present : [String(effect.with['character'] ?? who ?? main)]
          // Somebody without a sheet leans nowhere.
          const leaning = named.map((c) => creatureOf(world, c)).filter((c) => c !== undefined && world.game.creatures[c]) as string[]
          return withLost(edit(world, (w) => { for (const c of leaning) for (const l of content.leanings) if (bare(l.id) in effect.with) w.lean(c, l.id, Number(effect.with[bare(l.id)])) }))
        }
        case 'lose': {
          if (creature === undefined || !world.game.creatures[creature]) throw new Error(`${character} cannot be lost: nobody has said which creature of the rules they are.`)
          const rage = effect.with['berserk'] === false || !content.has(BERSERK) ? null : BERSERK
          const next = edit(world, (w) => { turnAgainst(w, creature, { side: FOES, feature: rage }) })
          if (!next.game.creatures[creature]!.lost) return next
          return isElsewhere(world, creature) ? leftThere(next, character, creature) : { ...next, here: [...without(world.here, character), character] }
        }
        case 'bestow': {
          const feature = String(effect.with['feature'])
          if (!content.ofKind('feature').some((f) => f.id === feature)) throw new Error(`bestow: ${feature} is no feature of the rules.`)
          const bearer = creatureOf(world, String(effect.with['character'] ?? who ?? party(world).main))
          if (bearer === undefined || !world.game.creatures[bearer]) return world
          const rounds = Math.ceil((Number(effect.with['hours'] ?? 0) * 3600 + Number(effect.with['minutes'] ?? 0) * 60) / ROUND)
          const ends: Ends[] = [...(rounds > 0 ? [{ on: 'clock' as const, at: world.game.clock + rounds }] : []), ...(effect.with['until-rest'] === true ? [{ on: 'rest' as const }] : [])]
          return withLost(edit(world, (w) => { w.applyFeature(bearer, feature, { source: bearer, ends }); syncFeatures(w, bearer) }))
        }
        case 'heal': {
          const once = effect.with['once'] === undefined ? null : String(effect.with['once'])
          if (once !== null && !content.ofKind('feature').some((f) => f.id === once)) throw new Error(`heal: ${once} is no feature of the rules.`)
          const { present, main } = party(world)
          const named = effect.with['party'] === true ? present : [String(effect.with['character'] ?? who ?? main)]
          const hurt = named.map((c) => creatureOf(world, c)).filter((c) => c !== undefined && (world.game.creatures[c]?.damage ?? 0) > 0) as string[]
          if (hurt.length === 0) return world
          const rounds = Math.ceil(Number(effect.with['hours'] ?? 0) * 3600 / ROUND)
          const ends: Ends[] = [rounds > 0 ? { on: 'clock', at: world.game.clock + rounds } : { on: 'rest' }]
          return edit(world, (w) => {
            for (const c of hurt) {
              if (once !== null && w.has(c, once)) continue
              if (w.heal(c, w.roll(String(effect.with['dice']), c, 'healing', 1, { use: 'healing' }), c) > 0 && once !== null) w.applyFeature(c, once, { source: c, ends })
            }
          })
        }
        case 'wound': {
          const { present, main } = party(world)
          const named = effect.with['party'] === true ? present : [String(effect.with['character'] ?? who ?? main)]
          const points = Math.max(0, Math.floor(Number(effect.with['points'])))
          return edit(world, (w) => {
            for (const c of named.map((it) => creatureOf(world, it))) if (c !== undefined && w.hp(c) > 1) w.creature(c).damage += Math.min(points, w.hp(c) - 1)
          })
        }
        case 'equip': {
          const wearer = creatureOf(world, String(effect.with['character'] ?? who ?? party(world).main))
          if (wearer === undefined || !world.game.party.some((m) => m.creature === wearer)) throw new Error(`equip: ${character} does not belong to the party.`)
          const found = owned(world).filter(({ item }) => item.base === effect.with['item'])
          if (found.length === 0 || found.some(({ item: { where } }) => where.at === 'worn' && where.creature === wearer)) return world
          return edit(world, (w) => {
            const { id } = found[0]!.item
            const slot = placeFor(w, wearer, id)
            if (!slot) return
            unequip(w, id)
            equip(w, wearer, id, slot)
          })
        }
        case 'arm': {
          const taker = creatureOf(world, String(effect.with['character'] ?? who ?? party(world).main))
          if (taker === undefined || !world.game.party.some((m) => m.creature === taker)) throw new Error(`arm: ${character} does not belong to the party.`)
          return edit(world, (w) => arm(w, taker))
        }
        case 'part': {
          const next = creature === undefined ? world : edit(world, (w) => { leaveParty(w, creature); w.creature(creature).side = OTHERS; w.touch() })
          return isElsewhere(world, creature ?? '') ? leftThere(next, character, creature!) : { ...next, here: [...without(world.here, character), character] }
        }
        case 'arrive':
          // Without a running scene, as in a playthrough, everybody is in one place.
          if (effect.with['in'] !== undefined && world.scene !== null && effect.with['in'] !== world.scene) return sendElsewhere(world, String(effect.with['in']), character, creature)
          return { ...fetched(world, character, creature), here: [...without(world.here, character), character] }
        case 'go-to': {
          if (creature === undefined || !isPresent(world, character, creature)) return world
          const { [creature]: _walk, ...walks } = world.walks
          const { [creature]: _errand, ...errands } = world.errands
          const { [creature]: _sent, ...sent } = world.sent ?? {}
          const { to, facing, exactly, walks: onFoot } = effect.with
          const goal: Sent = { to: to as Sent['to'], ...(typeof facing === 'number' ? { facing } : {}), ...(exactly === true ? { exactly } : {}), ...(onFoot === true && to === 'home' ? { walks: true } : {}) }
          // Whoever has no place gets one: arrivals().
          const { [creature]: place, ...places } = world.places
          return { ...world, places: goal.walks && place ? world.places : places, walks, errands, sent: { ...sent, [creature]: goal } }
        }
        case 'gather': {
          const ours = party(world).present.flatMap((c) => creatureOf(world, c) ?? []).filter((id) => !world.staying?.[id])
          const all = new Set([...ours, ...Object.values(world.game.creatures).filter((c) => c.link && ours.includes(c.link.to)).map((c) => c.id)])
          const rest = <T>(of: Readonly<Record<string, T>>): Record<string, T> => Object.fromEntries(Object.entries(of).filter(([id]) => !all.has(id)))
          const goal = { to: effect.with['to'] as Sent['to'], ...(effect.with['toward'] === undefined ? {} : { toward: effect.with['toward'] as Sent['to'] }) }
          return { ...world, places: rest(world.places), walks: rest(world.walks), sent: { ...world.sent, ...Object.fromEntries(ours.map((id) => [id, goal])) } }
        }
        case 'stay-in': {
          const movement = String(effect.with['movement'])
          if (creature === undefined || !isPresent(world, character, creature) || world.staying?.[creature]?.movement === movement) return world
          return { ...world, staying: { ...world.staying, [creature]: { movement } } }
        }
        case 'get-up': {
          if (creature === undefined || !world.staying?.[creature]) return world
          const { [creature]: _staying, ...staying } = world.staying
          return { ...world, staying }
        }
        case 'overcome':
          if (creature === undefined) throw new Error(`${character} cannot be overcome: nobody has said which creature of the rules they are.`)
          return overcome(world, content, [creature], 'story', Number(effect.with['times'] ?? 1))
        case 'set-object': {
          const [object, to] = [String(effect.with['object']), String(effect.with['to']) as ObjectState]
          if (to === 'gone' || !SET_STATES.includes(to)) throw new Error(`"${to}" is no state of an object. Possible: ${SET_STATES.join(', ')}.`)
          const [scene, key] = named(world, object)
          if ((scene === null || scene === world.scene) && world.game.zones[key]?.trap) return edit(world, (w) => setTrap(w, key, to as TrapState))
          return scene === null || scene === world.scene ? { ...world, objects: { ...world.objects, [key]: to } } : setElsewhere(world, scene, key, to)
        }
        case 'show-secret': {
          const [scene, key] = named(world, String(effect.with['secret']))
          if (scene !== null && scene !== world.scene) return showElsewhere(world, scene, key)
          const known = Object.keys(world.game.secrets)
          if (!known.includes(key)) throw new Error(`There is no hidden thing "${key}" here.${known.length > 0 ? ` There are: ${known.join(', ')}.` : ''}`)
          // Not by reveal(): nobody has found it, so nobody learns from it.
          return edit(world, (w) => { w.state.secrets[key]!.found ??= TOLD })
        }
        case 'set-stance': {
          const [faction, to] = [String(effect.with['faction']), String(effect.with['to']) as Stance]
          if (!STANCES.includes(to)) throw new Error(`"${to}" is no stance. Possible: ${STANCES.join(', ')}.`)
          return { ...world, stances: { ...world.stances, [nameOf(faction)]: to } }
        }
        case 'tell-of': {
          const about = String(effect.with['creature'])
          if (!content.ofKind('creature').some((c) => c.id === about)) throw new Error(`tell-of: ${about} is no creature of the rules.`)
          return edit(world, (w) => learn(w, about, Number(effect.with['parts'] ?? ALL_KNOWN)))
        }
        case 'reroll-point': {
          const { rerolls } = house()
          const lucky = creatureOf(world, String(effect.with['character'] ?? who ?? party(world).main))
          return rerolls && lucky !== undefined ? withPoints(world, content, rerolls, lucky, Number(effect.with['count'] ?? 1)) : world
        }
        case 'begin-act': return { ...world, act: String(effect.with['act']) }
        case 'set-interface': return { ...world, skin: String(effect.with['to']) }
        case 'set-preparations': return { ...world, preparations: { ...world.preparations, open: effect.with['open'] === true } }
        case 'leave-behind': return creature === undefined ? world : leaveBehind(world, content, creature)
        case 'walk-off': return { ...fetched(world, character, creature), here: without(world.here, character) }
        case 'stay-awake': return { ...world, resting: null }
        case 'travel': return { ...world, journey: { to: String(effect.with['to']), arrive: effect.with['arrive'] === undefined ? null : String(effect.with['arrive']), ...(effect.with['anyway'] === true ? { anyway: true } : {}) } }
        default: throw new Error(`Nobody has said what "${effect.do}" does.`)
      }
    },
    setFate(world, character, fate) {
      const creature = creatureOf(world, character)
      const next = fate === 'departed' ? { ...fetched(world, character, creature), here: without(world.here, character) } : world
      if (creature === undefined || !next.game.creatures[creature]) return next
      return edit(next, (w) => become(w, creature, fate))
    },
    setHostile(world, character, hostile) {
      const creature = creatureOf(world, character)
      if (creature === undefined || !world.game.creatures[creature]) return world
      const friend = world.game.party.some((m) => m.creature === creature)
      const side = hostile ? FOES : friend ? HEROES : OTHERS
      if (!hostile && world.grudges.includes(creature)) world = { ...world, grudges: world.grudges.filter((id) => id !== creature) }
      if (world.game.creatures[creature]!.side === side) return world
      return edit(world, (w) => { w.creature(creature).side = side; w.touch() })
    },
    witnesses(world, victim) {
      return look(world.game, content, (w) => [...world.here, ...party(world).present].filter((c) => {
        const id = creatureOf(world, c)
        return c !== victim && (id === undefined || !world.game.creatures[id] || (w.isUp(id) && Boolean(w.rule(id, 'can-act'))))
      }))
    },
    outlook(world, check) {
      const ask = commandOf(world, check)
      const because = whyNot(world.game, ask, content)
      if (because !== null) return { possible: false, because }
      const bonus = house().help ? totalWithHelp(world, content, check, house().prepare) : numbersOf(ask, world.game, content).total
      if (bonus === null) return { possible: false, because: 'This cannot all be done.' }
      return { possible: true, bonus, chance: chanceOf(check, bonus) }
    },
    check(given, check, answers) {
      const { help, prepare, rerolls } = house()
      const ready = help ? helped(given, content, check, prepare) : { world: given, names: [], noticed: false }
      if (typeof ready === 'string') return { status: 'refused', because: ready }
      const paid = check.again && rerolls ? withPoints(ready.world, content, rerolls, creatureOf(given, check.roller) ?? '', -check.again) : ready.world
      const about = { ...(ready.names.length > 0 ? { helps: ready.names } : {}), ...(ready.noticed ? { noticed: true } : {}) }
      const world = paid
      // With a seed, this one roll has dice of its own, and those of the game stay as they are.
      const { dice } = world.game
      const start = check.seed === null ? world.game : { ...world.game, dice: seededDice(check.seed) }
      let result = execute(start, { ...commandOf(world, check), one: check.one, twenty: check.twenty } as Command, content)
      for (const choice of answers) if (result.status === 'question') result = answer(result.state, choice, content)
      if (result.status === 'question') return { status: 'question', question: { id: result.question.id, text: result.question.prompt, options: result.question.options.map((o) => ({ id: o.id, text: o.label })) } }
      if (result.status === 'rejected') return { status: 'rolled', world, success: false, natural: null, bonus: 0, total: 0 }
      const rolled = result.events.findLast((e) => e.type === 'check')
      if (rolled?.type !== 'check') throw new Error('The rules rolled no check.')
      const { success, natural, bonus, total } = rolled
      const after = { ...world, game: check.seed === null ? result.state : { ...result.state, dice } }
      // The next roll finds them again. Somebody who minds magic would see it, so nobody does it in front of them.
      return { status: 'rolled', world: (check.notices ?? []).length > 0 ? after : keepUp(after, { content, settings: { ...(prepare ? { prepare } : {}) } }), success, natural: natural || null, bonus, total, ...about }
    },
    helps: (world, check) => (house().help ? helpsWith(world, content, check, house().prepare) : { given: [], offers: [], best: [], most: [] }),
    again(world, roller) {
      const { rerolls } = house()
      return rerolls ? { name: rerolls.name, most: rerolls.most, left: pointsLeft(world, content, rerolls, creatureOf(world, roller) ?? '') } : null
    },
    rolled({ game: { arranged: _, ...game }, ...before }, { game: { dice, arranged } }) { return { ...before, game: { ...game, dice, ...(arranged ? { arranged } : {}) } } },
    follow(world, deed) {
      const { checks, quests } = content.experience
      const fights = (deed.what === 'check' ? checks : quests) * deed.worth
      return fights > 0 ? earn(world, content, `${deed.what}:${deed.id}`, { reason: deed.what, about: deed.id, fights }) : world
    },
    ...(content.outside ? { hand: (world, story, about) => ({ ...world, game: withOutside(world.game, around(world, story, { content: about, host })) }) } satisfies Partial<Host<StoryWorld>> : {}),
    save: ({ game, ...rest }) => ({ ...rest, game: JSON.parse(saveGame(game, '')) as Json }) as unknown as Json,
    load(json) {
      // Older saves knew only the names of what lies at home.
      const { game, stash = {}, ...rest } = json as unknown as Omit<StoryWorld, 'game'> & { game: Json; stash?: Record<string, number> }
      const loaded = loadGame(JSON.stringify(game), content)
      if (!loaded.ok) throw new Error(loaded.problems.join(' '))
      const state = Object.keys(stash).length === 0 ? loaded.state : change(loaded.state, content, (w) => {
        container(w, STASH)
        for (const [item, count] of Object.entries(stash)) if (content.has(item)) for (let i = 0; i < count; i++) addItem(w, { item }, { at: 'in', container: STASH })
      }).state
      return { ...newRun(), ...structuredClone(rest), preparations: readPreparations(rest.preparations), game: state }
    },
  }
  return host
}

/** The creature follows its fate in the story. What the rules have done already stays as it is. */
function become(w: World, creature: string, fate: FateName): void {
  const c = w.creature(creature)
  if (fate === 'dead') c.dead = true
  if (fate === 'departed') leaveParty(w, creature)
  // The rules may have killed somebody whom the story still needs.
  if (fate === 'unconscious' && c.dead) {
    c.dead = false
    c.stable = true
    if (w.hp(creature) < -1) w.heal(creature, -1 - w.hp(creature), creature)
    if (w.hp(creature) < 0 && w.isUp(creature)) w.applyFeature(creature, 'feature.dying', { source: creature })
  }
  if (fate === 'unconscious' && w.isUp(creature)) w.applyFeature(creature, 'feature.knocked-out', { source: creature })
  if (fate === 'alive') {
    c.dead = false
    c.stable = true
    w.removeFeature(creature, 'feature.knocked-out', 'woke up')
    const hp = w.hp(creature)
    if (hp < 1) w.heal(creature, 1 - hp, creature)
  }
  w.touch()
}

/** What the story has to hear once a fight is over: how it ended, and who did not get up again. For story.report(). */
export function afterFight(before: StoryWorld, fought: GameState, content: Content): { world: StoryWorld; events: OutsideEvent[] } {
  const main = before.game.party[0]?.creature
  const fates = Object.entries(before.creatures).flatMap(([character, creature]): OutsideEvent[] => {
    const [was, now] = [before.game.creatures[creature], fought.creatures[creature]]
    if (!was || !now || was.dead) return []
    // Whoever has got away, or was spared, does not come back.
    if (fought.encounter?.gone.includes(creature) && now.side !== HEROES && !before.game.party.some((m) => m.creature === creature)) return [{ type: 'fate', character, is: 'departed', ...(main === undefined ? {} : { by: characterOf(before, main) }) }]
    const down = now.dead ? 'dead' : look(fought, content, (w) => w.isUp(creature)) ? null : 'unconscious'
    return down === null ? [] : [{ type: 'fate', character, is: down, ...(main === undefined ? {} : { by: characterOf(before, main) }) }]
  })
  const { winner, outcome } = fought.encounter ?? {}
  const how = outcome === 'fled' || outcome === 'parted' ? outcome : winner === HEROES ? 'won' : 'lost'
  return { world: { ...before, game: { ...fought, encounter: null } }, events: [...fates, { type: 'action', action: 'fight', outcome: how }] }
}

/** The items that quests, dialogues and rules of a story ask about or take. */
export function itemsThatMatter(story: { content: StoryContent }): Set<string> {
  const text = JSON.stringify((['quest', 'dialogue', 'contribution'] as const).flatMap((kind) => story.content.all(kind) as unknown[]))
  return new Set([...text.matchAll(/"((?:item|group)\.[a-z0-9-]+)"/g)].flatMap((m) => story.content.members(m[1]!)))
}

/** All items of the rules for a story, so that it can give away a longsword without describing it. For readContent(). */
export const itemsForStory = (content: Content): { data: Json }[] =>
  content.ofKind('item').map((item) => ({ data: { id: item.id, name: item.name, summary: item.text || item.name, ...(item.goods ? { goods: true } : {}), ...(item.note ? { note: true } : {}), ...(item.quest ? { quest: item.quest } : {}), ...(item.price === undefined ? {} : { price: item.price }), weight: item.weight, ...(item.fits === undefined ? {} : { fits: item.fits }) } }))

/** Items of a story as items of the rules, for buildContent(). Those the rules know already stay as they are. */
export const storyItems = (definitions: readonly { data: unknown; source?: string }[], known: Pick<Content, 'has'>): ContentPack => ({
  name: 'story', handlers: [],
  definitions: definitions.flatMap(({ data, source }) => {
    const item = data as { id?: unknown; name?: unknown; summary?: unknown; price?: unknown; weight?: unknown; fits?: unknown; goods?: unknown; note?: unknown; quest?: unknown; story?: unknown } | null
    if (typeof item?.id !== 'string' || kindOf(item.id) !== 'item' || known.has(item.id)) return []
    const quest = item.quest ?? (item.story === true ? true : undefined)
    return [{ data: { id: item.id, name: item.name, text: item.summary, slot: 'none', ...(item.goods === undefined ? {} : { goods: item.goods }), ...(item.note === undefined ? {} : { note: item.note }), ...(quest === undefined ? {} : { quest }), ...(item.price === undefined ? {} : { price: item.price }), ...(item.weight === undefined ? {} : { weight: item.weight }), ...(item.fits === undefined ? {} : { fits: item.fits }) }, ...(source === undefined ? {} : { source }) }]
  }),
})

type StoryParts = { definitions: { data: unknown; source?: string }[]; hooks?: AnyHook[]; words?: StoryWords }
function readStory(rules: Content, { definitions, hooks = [], words = {} }: StoryParts) {
  const said = houseRulesOf(definitions)
  let opened: StoryContent | null = null
  const host = storyHost(rules, words, () => (opened ? houseRulesOf([{ data: opened.settings }]) : said))
  const read = readContent({ definitions: withKnown(itemsForStory(rules), definitions), vocabulary: host.vocabulary, hooks })
  opened = read.content
  return { host, ...read }
}
/** A story that is played with the rules: `rules` already has its items, see storyItems(). */
export function openStory(rules: Content, parts: StoryParts): Story<StoryWorld> {
  const { content, host } = readStory(rules, parts)
  return createStory({ content, host })
}
/** What is wrong with the files of a story: shapes, names and references. It does not play the quests through; "pnpm check" does. */
export function storyProblems(rules: Content, parts: StoryParts): Problem[] {
  const { content, problems } = readStory(rules, parts)
  return [...problems, ...checkContent(content)]
}

/** The groups of a story as factions, for the scenes it is told in. They go by their names without the stamp. */
export const factionsOf = (story: Pick<Story<StoryWorld>, 'content'>): Record<string, Faction> =>
  Object.fromEntries(story.content.all('group').map((g) => [nameOf(g.id), { name: g.name, as: g.as ?? 'foe', toward: Object.fromEntries(Object.entries(g.toward ?? {}).map(([id, s]) => [nameOf(id), s])) }]))
