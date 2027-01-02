// What is always on the screen, ready to be shown: the party, the order of turns, the action bar and the quest.
// Like the pages of the book, these pieces never see the Studio: docs/cookbook/hand-a-page-over.md
import { dyingWords, nameOfPage, pinName, PLACES, plightOf, plightWords, settingsOf, steeredBy, type Ability, type LogLine } from '@fukuro/crpg'
import type { BarPart, BarThing, Effected, Hero, LogEntry, MomentNow, Notice, Pages, PartyFace, PersonPlight, TurnFace } from '@fukuro/game'
import { currentActor, isOpen, lastingPicks, look, openPicks, progressOf, type Content, type GameState, type World } from '@fukuro/rules'
import type { JournalEntry } from '@fukuro/story'
import { goTo, openChapter } from '../game/book.ts'
import { goingAlong } from '../game/rises.ts'
import { isFind, isMoment, isWord, type Message } from '../game/messages.ts'
import { STRIP } from '../game/desk.ts'
import { colorOf } from '../game/looks.ts'
import { symbolOf, symbolOfEffect } from '../game/symbols.ts'
import type { Tale } from '../story/tale.ts'
import { hasSets, takeSet } from '../game/sets.ts'
import { setsShown } from './weapon-sets.ts'
import type { Studio } from '../studio.ts'

export const ACTIONS = [['standard', 'Standard'], ['move', 'Move'], ['swift', 'Swift']] as const

const LEVEL = 'a level is ready'
const grown = new WeakMap<GameState, Map<string, string | null>>()
/** What there is to choose for a hero, or null. Faces, sheets and the bar all ask, so it is worked out once for each state. */
export function growthOf(w: World, id: string): string | null {
  let all = grown.get(w.state)
  if (!all) grown.set(w.state, (all = new Map()))
  if (!all.has(id)) all.set(id, growth(w, id))
  return all.get(id)!
}
function growth(w: World, id: string): string | null {
  const creature = w.state.creatures[id]!
  // A companion goes up with its master. What its class lets the player choose is asked for like anything else.
  const pet = creature.link?.by !== undefined
  if (creature.dead || creature.progressions.length === 0 || !w.state.party.some((m) => m.creature === (pet ? creature.link!.to : id))) return null
  return !pet && progressOf(w, id).ready > 0 ? LEVEL : isOpen(lastingPicks(openPicks(w, id))) ? 'something is still to be chosen' : null
}
/** The sign on a face: what there is to choose for them, or that their level waits for the one of their master. `rises`: it is a level. */
export function signOf(w: World, id: string): { growth: string | null; rises: boolean } {
  const growth = growthOf(w, id)
  const master = goingAlong(w.state, w.content).get(id)
  return { growth: growth ?? (master ? `a level is ready, together with ${w.state.creatures[master]!.name}` : null), rises: growth === LEVEL || master !== undefined }
}
/** Who goes up next when somebody is done: whoever has a level to take, and then whoever still has something to choose. */
export function whoIsNext(state: GameState, content: Content, party: readonly string[], done: string): string[] {
  return look(state, content, (w) => {
    const all = party.filter((id) => id !== done && growthOf(w, id) !== null)
    const level = (id: string) => growthOf(w, id) === LEVEL
    return [...all.filter(level), ...all.filter((id) => !level(id))]
  })
}
interface Known { hp: number; maxHp: number; up: boolean; color: string; growth: string | null; rises: boolean; plight: PersonPlight | null; dying: string | null }
/** Reading a creature costs a little, and the pieces are drawn often. They are only read again when something has changed. */
const known = new WeakMap<GameState, Map<string, Known>>()
function knownOf({ tale }: Studio, state: GameState, content: Content, id: string): Known {
  let all = known.get(state)
  if (!all) known.set(state, (all = new Map()))
  let it = all.get(id)
  if (!it) all.set(id, (it = look(state, content, (w): Known => {
    const plight = plightOf(w, id, tale ? settingsOf(tale.deps).held : undefined)
    return {
      hp: w.hp(id), maxHp: w.stat(id, 'hp').total, up: w.isUp(id), color: colorOf(w, w.state.creatures[id]!), ...signOf(w, id),
      dying: dyingWords(w, id) || null,
      plight: plight && { kind: plight.kind ?? 'confused', name: plight.name, text: plight.text, left: plight.left, words: plightWords(w, plight), ...symbolOfEffect(plight.feature, true, content) },
    }
  })))
  return it
}
/** The faces of the party, on the road and in a fight. */
/** What stays on by itself is one sign on the road, without a time: five that never change would only hide those that do. In a fight each of them is there and runs out. */
export function folded(effects: readonly Effected[], kept: readonly string[]): readonly Effected[] {
  const mine = effects.filter((it) => !it.harms && kept.includes(it.name))
  if (mine.length === 0) return effects
  const { glyph, color } = mine[0]!
  const names = mine.map((it) => it.name).join(', ')
  return [...effects.filter((it) => !mine.includes(it)), { ...(mine.length === 1 ? { name: names, glyph } : { name: 'Little blessings', glyph: 'blessings' }), color, harms: false, words: `All the time: ${names}.` }]
}
export function facesOf(studio: Studio, heroes: readonly Hero[]): Pages['party'] {
  const { tale, commander: leads, desk: open, session, stage } = studio
  const [commander, desk] = [leads!, open!]
  const { content, snapshot: { state, shown, busy } } = session!
  const road = desk.onTheRoad ? tale : null
  const { encounter } = shown
  const current = encounter ? currentActor(encounter) : null
  const { actor, group } = commander
  const wanted = road?.deed ? road.targets() : []
  const aimedAt = (id: string): boolean => (road ? wanted.includes(id) : commander.aimsAt(id))
  const faceOf = (hero: Hero): PartyFace => {
    const { id } = hero
    const { plight, growth, rises, dying } = knownOf(studio, shown, content, id)
    const aimed = aimedAt(id)
    const ready = !road && group.includes(id) && id !== actor
    const waits = road !== null && road.isAway(id)
    const alone = road !== null && !waits && road.isAlone(id)
    const leading = road?.leader === id
    const wants = road !== null && road.hasSign(id)
    const turn = state.encounter?.turns[id]
    const ended = ready && (state.encounter?.ended.includes(id) ?? false)
    const begun = id === actor || ended || (state.encounter?.waiting.includes(id) ?? false)
    return {
      ...hero, effects: road ? folded(hero.effects, road.ready.keptOn(id).map((it) => content.feature(it).name)) : hero.effects, wants, aimed, ready, ended, waits, alone, leads: leading, selected: id === desk.selected, acting: !road && busy && id === current,
      note: road ? (aimed ? `${road.deed!.ability.name} for ${hero.name}` : waits ? 'Waits somewhere else' : wants ? 'Wants to talk to you' : alone ? 'Is on their own' : leading ? 'Goes first, and does the talking' : null) : aimed ? 'Aim at them' : dying ?? (ended ? 'Has ended the turn, and can still go on with it' : ready ? 'Can act now' : null),
      left: road || !group.includes(id) ? null : ACTIONS.map(([cost, name]) => ({ cost, name, spent: begun && turn !== undefined && turn[cost] < 1 })),
      plight, growth, rises, risen: tale?.rises.now.includes(goingAlong(shown, content).get(id) ?? id) ?? false,
    }
  }
  return {
    data: { people: heroes.map(faceOf), fight: !road },
    orders: {
      press(id) {
        if (!heroes.some((it) => it.id === id)) return
        if (aimedAt(id)) { if (road) void road.turnTo({ do: 'aid', id }); else commander.clickOn(id) }
        else if (road && id === desk.selected) stage?.focus(id)
        else desk.select(id)
      },
      part(id) { if (road && heroes.length > 1 && !road.isAway(id)) road.stay(id, !road.isAlone(id)) },
      open(id) { if (road ? !road.deed && !road.strike : !aimedAt(id)) { if (id !== desk.selected) desk.select(id); goTo(studio, 'hero') } },
    },
  }
}
/** Whoever comes next. Those who can act in any order they like are together. */
export function turnsOf(studio: Studio): Pages['turns'] {
  const commander = studio.commander!
  const { content, snapshot: { shown } } = studio.session!
  const encounter = shown.encounter
  if (!encounter) return { data: { round: 0, surprise: false, why: null, blocks: [] }, orders: { press() {}, point() {}, look() {} } }
  const overture = studio.overture.now !== null
  // Whoever chooses a skill wants to see chances and names. The words lie just where they are.
  const chooses = commander.armed !== null || commander.looksAt() !== null
  const why = !overture && !chooses && encounter.round <= 1 && studio.shownWhy
  const current = currentActor(encounter)
  const { group } = commander
  const entries = encounter.order.filter((e) => shown.creatures[e.creature])
  // Whoever goes on now moves to the front of the order; on the screen everybody of the group keeps their place.
  const joined = entries.filter((e) => group.includes(e.creature)).sort((a, b) => b.initiative - a.initiative || a.creature.localeCompare(b.creature))
  const first = entries.find((e) => group.includes(e.creature))?.creature
  const blocks = entries.flatMap(({ creature: id }) => (!group.includes(id) ? [[id]] : id === first ? [joined.map((e) => e.creature)] : []))
  const faceOf = (id: string): TurnFace => {
    const { name, dead, side } = shown.creatures[id]!
    const { hp, maxHp, up, color, plight } = knownOf(studio, shown, content, id)
    return { id, name, hp, maxHp, health: Math.max(0, Math.min(1, hp / Math.max(1, maxHp))), up, dead, mine: side === 'heroes', color, plight, current: id === current && !overture, ended: encounter.ended.includes(id) && group.includes(id), aimed: commander.aimsAt(id), initiative: overture ? encounter.order.find((e) => e.creature === id)!.initiative : null, unaware: encounter.surprise && encounter.unaware.includes(id) }
  }
  return {
    data: { round: encounter.round, surprise: encounter.surprise, why: why || null, blocks: blocks.map((ids) => ids.map(faceOf)) },
    orders: {
      press(id) { if (commander.aimsAt(id)) commander.clickOn(id); else { studio.inspect(id); studio.stage?.focus(id) } },
      point(id) { if (id === null) commander.point(null); else commander.pointAt(id) },
      // Of an enemy the bestiary knows something. A hero has pages of their own, with the spells in them.
      look(id) {
        if (!studio.desk!.party.includes(id)) studio.lookClosely(id)
        else if (!commander.aimsAt(id)) { if (id !== studio.desk!.selected) studio.desk!.select(id); void goTo(studio, 'hero') }
      },
    },
  }
}

/** So many lines are drawn at most. The game remembers more. */
const LINES = 300
export const logOf = (studio: Studio): Pages['log'] => ({
  data: { lines: linesOf(studio.session!.snapshot.log) },
  orders: { close: () => studio.showSide(null) },
})
const entries = new WeakMap<LogLine, LogEntry>()
/** Each line becomes an object once, however often the log is drawn. */
const linesOf = (log: readonly LogLine[]): LogEntry[] => log.slice(-LINES).map((line) => {
  const known = entries.get(line)
  if (known) return known
  const { seq, ...rest } = line
  const entry: LogEntry = { ...rest, id: seq }
  entries.set(line, entry)
  return entry
})

export const dreamOf = ({ dreams }: Studio): Pages['dream'] => ({ data: { dream: dreams.now }, orders: { skip: () => dreams.skip() } })
export const bannerOf = (studio: Studio): Pages['banner'] => {
  const { combat } = studio.backstage
  return { data: { banner: combat.banner }, orders: { dismiss(id) { if (combat.banner?.stays) return; combat.clear(id); studio.refreshPicture() } } }
}
/** Something lies over the world, and nobody sees what stands on it. */
const isCovered = (studio: Studio): boolean => { const { tale, curtain } = studio; return Boolean(curtain) || studio.recap.holds || openChapter(studio) !== null || Boolean(tale && (tale.goods || tale.night || tale.ready.open)) }
/** What can be seen of the messages now. While a window lies over the world, or a scene has not begun yet, what has happened waits, and its time with it. */
export function newsNow(studio: Studio): readonly Message[] {
  const { tale, session } = studio
  // Where there is little room, the dice need the same place.
  const small = /snug|low/.test(globalThis.document?.documentElement.dataset['room'] ?? '')
  // How the fight has ended is read first.
  const { banner } = studio.backstage.combat
  if (isCovered(studio) || (banner !== null && banner.kind !== 'begin' && banner.kind !== 'show') || (small && studio.tray.lanes.length > 0)) return []
  // A new level is told together with its sound.
  const later = (tale?.rises.waiting.length ?? 0) > 0
  // One after the other where three would fill the picture.
  return session!.messages.all.filter((it) => !isMoment(it.kind) && !(later && it.kind === 'level')).slice(0, small ? 1 : undefined)
}
export function newsOf(studio: Studio): Pages['news'] {
  const { messages } = studio.session!
  return {
    data: { messages: newsNow(studio).map(({ id, kind, title, text, pictures, going }) => ({ id, kind: kind as Notice['kind'], title, text, pictures, going })) },
    orders: { dismiss: (id) => messages.burst(id), hold: (on) => messages.hold(on) },
  }
}
/** What happens right now. A plain word is an answer, so it comes at once, whatever is open. A find waits until the world can be seen, and until nothing else stands in its place. */
export function momentsShown(studio: Studio): readonly Message[] {
  const { tale, session } = studio
  const later = isCovered(studio) || studio.backstage.combat.banner !== null || Boolean(tale && (tale.talk || tale.asking || tale.meeting))
  return session!.messages.all.filter((it) => isWord(it.kind) || (isFind(it.kind) && !later))
}
export function momentOf(studio: Studio): Pages['moment'] {
  const { messages } = studio.session!
  return {
    data: { moments: momentsShown(studio).map(({ id, kind, title, text, sub, going }) => ({ id, kind: kind as MomentNow['kind'], title, text, sub, going })) },
    orders: { dismiss: (id) => messages.burst(id) },
  }
}
/** What stands large in the picture and can be put away now. Null: nothing. */
export function inTheWay(studio: Studio): (() => void) | null {
  if (!studio.session || studio.tale?.showing) return null
  const { banner } = studio.backstage.combat
  if (banner && !banner.stays && studio.tray.lanes.length === 0) return () => bannerOf(studio).orders.dismiss(banner.id)
  const find = momentsShown(studio).find((it) => isFind(it.kind) && !it.going)
  if (find) return () => studio.session!.messages.burst(find.id)
  return studio.recap.offered ? () => studio.recap.decline() : null
}
/** The one the player follows, or else the most important open one, so that nobody has to look it up. */
export const questNow = (tale: Tale): JournalEntry | null => tale.following ?? tale.journal.filter((q) => q.status === 'active' && q.partOf === undefined).sort((a, b) => Number(b.main) - Number(a.main))[0] ?? null
export function questOf(studio: Studio): Pages['quest'] {
  const { tale } = studio
  const pin = tale?.followedPin ?? null
  const quest = tale ? questNow(tale) : null
  return {
    // A waypoint of the player goes first: it is what the needle leads to.
    data: pin ? { quest: { id: pin.id, name: pinName(pin.id), main: false, next: 'Your own waypoint' }, followed: true } : { quest: quest && { id: quest.quest, name: quest.name, main: quest.main, next: tale!.nextStep(quest) }, followed: quest !== null && tale!.following?.quest === quest.quest },
    orders: {
      open() { if (pin) goTo(studio, 'map'); else if (quest) { goTo(studio, 'journal'); studio.desk?.choose(quest.quest) } },
      way() {
        const [pointer, stage] = [tale?.pointer, studio.stage]
        if (!pointer || !stage) return null
        const { from, toward, left } = pointer
        const [a, b] = [stage.toScreen(from), stage.toScreen({ x: from.x + toward[0], y: from.y + toward[1], height: from.height ?? 0 })]
        return { feet: Math.max(5, Math.round(left) * 5), angle: Math.atan2(b.x - a.x, a.y - b.y) }
      },
    },
  }
}

/** So close to the goal, in squares, nobody needs to be told the way. */
const THERE = 4
/** Clockwise from the top of the small map, in radians, for a way over the squares. `turn`: how far the small map is turned. */
export const bearingOn = (dx: number, dy: number, turn: number): number => Math.atan2(dx, -dy) + turn
/** How far the small map is turned, so that up on it is away from the camera. */
export const turnOfMap = ({ settings, stage }: Pick<Studio, 'settings' | 'stage'>): number => (settings.minimap === 'north' || !stage ? 0 : (stage.camera.shown().rotation * Math.PI) / 180)
export function minimapOf(studio: Studio): Pages['minimap'] {
  const tale = studio.tale!
  const { minimap } = studio.settings
  return {
    data: { name: tale.scene.name, turns: minimap !== 'north' },
    orders: {
      open: () => goTo(studio, 'map'),
      turn: () => studio.set({ minimap: minimap === 'north' ? 'view' : 'north' }),
      bearings() {
        const { pointer, leader } = tale
        const turn = turnOfMap(studio)
        const facing = ((leader === null ? null : tale.standing(leader))?.facing ?? 180) * (Math.PI / 180)
        return { turn, facing: bearingOn(Math.sin(facing), Math.cos(facing), turn), way: pointer && pointer.left > THERE ? bearingOn(pointer.toward[0], pointer.toward[1], turn) : null }
      },
    },
  }
}

/** What is being aimed, on the road or in a fight. */
function aimingOf({ tale, commander: leads, desk: open, pad }: Studio, id: string): Pages['bar']['data']['aiming'] {
  const [commander, desk] = [leads!, open!]
  if (desk.onTheRoad) {
    if (!tale) return null
    const { deed, strike } = tale
    const option = strike?.commander.aiming()?.option
    const many = strike ? strike.blow || option?.kind === 'creatures' : deed !== null
    const words = strike ? `${strike.ability.name}: ${many ? 'at whom' : 'where'}?` : deed ? `${deed.ability.name}: for whom?` : tale.armed ? 'Attack whom?' : null
    const count = strike ? (option?.kind === 'creatures' ? option.count : 1) : deed?.count ?? 1
    return words === null ? null : { words: `${words}${count > 1 ? ` ${tale.chosen} of ${count}` : ''}`, ready: tale.finish !== null, ...(tale.finish === null ? {} : { finish: tale.finish, press: pad.everybody ? 'a' : 'y' }), ...(tale.onFor === null ? {} : { note: tale.onFor }) }
  }
  const [aim, { armed, chosen }] = [commander.aiming(), commander]
  if (!aim && !armed) return null
  const name = aim ? aim.option.name : armed!.kind === 'delay' ? 'Act after whom?' : commander.kitOf(id).find((a) => commander.isArmed(a))?.name ?? 'Aim'
  return { words: `${name}${aim?.option.kind === 'creatures' && aim.option.count > 1 ? `: ${chosen.length} of ${aim.option.count}` : ''}`, ready: aim?.option.kind === 'self' || chosen.length > 0, ...(chosen.length > 0 ? { press: 'y' as const } : {}) }
}
/** What a walk in a fight waits for. */
function asksOf({ commander, desk }: Studio): Pages['bar']['data']['asks'] {
  const asks = desk!.onTheRoad ? null : commander!.waitsForYes
  if (!asks) return null
  const { danger, why, deed, by } = asks
  return { danger, why, deed, press: by === 'place' ? 'a' : 'y', again: by === 'button' ? 'Press “Do it” again' : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'Tap again' : 'Click again' }
}
/** "8", or "8:2" inside of a group. */
const placeOf = (key: string): { slot: number; i?: number } => { const [slot, i] = key.split(':').map(Number); return i === undefined ? { slot: slot! } : { slot: slot!, i } }
/** The action bar of whoever is selected. */
export function barOf(studio: Studio, hero: Hero): Pages['bar'] {
  const { tale, commander: leads, desk: open, session } = studio
  const [commander, desk] = [leads!, open!]
  const { content, score, snapshot: { state, shown } } = session!
  const { id } = hero
  const mine = desk.onTheRoad || commander.actor === id
  const thing = (ability: Ability, key: string): BarThing => {
    const { slot, i } = placeOf(key)
    return { id: key, name: ability.name, ...symbolOf(ability, state, content), left: ability.left, problem: ability.problem, nobody: ability.nobody, on: ability.on === true, aimed: mine && desk.isAimed(ability), lit: desk.light?.slot === slot && desk.light.i === i }
  }
  const all = desk.cells(id).map((cell, slot): BarPart | null => (cell ? { ...thing(cell.front, `${slot}`), title: cell.title, wanted: cell.wanted?.name ?? null, group: cell.group ? cell.all.map((it, i) => thing(it, `${slot}:${i}`)) : null, open: cell.group && desk.opened === slot } : null))
  const current = shown.encounter ? currentActor(shown.encounter) : null
  const options = mine && !desk.onTheRoad ? commander.options : null
  const ground = desk.lies(id)
  return {
    data: {
      hero, mine, waits: desk.waits(id), fight: !desk.onTheRoad, ground, places: all.slice(0, PLACES), own: all.slice(PLACES),
      pages: ground ? [] : desk.pages(id).map((page, n) => ({ name: nameOfPage(page, commander.kitOf(id), content), open: n === desk.pageOf(id), mark: page.mark ?? null })), on: desk.onNow(id).map((it, n) => thing(it, `${STRIP + n}`)),
      attacks: studio.commander?.actor === id && !studio.session?.score.open ? studio.commander.attacksLeft : null, asks: mine ? asksOf(studio) : null, aiming: aimingOf(studio, id), plight: knownOf(studio, shown, content, id).plight, computer: steeredBy(shown, content, id) === 'ai', sets: setsBeside(studio, id),
      actions: options && ACTIONS.map(([cost, name]) => ({ cost, name, spent: options.turn[cost] < 1 })),
      turn: desk.onTheRoad || options ? null : score.playing ? 'The score plays' : current === id ? 'Acting' : `${current ? shown.creatures[current]?.name : 'Nobody'} acts`,
    },
    orders: {
      press: (key) => desk.press(placeOf(key)),
      explain(key) { const it = desk.abilityAt(placeOf(key)); if (it) desk.openAt(it) },
      change: () => desk.change(),
      openPage: (n) => desk.openPage(n),
      confirm() { if (desk.onTheRoad) tale?.confirm(); else commander.confirm() },
      cancel: () => void desk.unaim(true),
      takeSet: (index) => { if (hasSets(studio, id)) takeSet(studio, index) },
    },
  }
}
/** Once somebody has made a second set, all that have something in them stand beside the bar. */
function setsBeside(studio: Studio, id: string): Pages['bar']['data']['sets'] {
  if (!hasSets(studio, id)) return null
  const all = setsShown(studio, id)
  return all.filter((it) => it.pictures.length > 0).length < 2 ? null : all.map(({ name, held, words, pictures, note, problem }) => ({ name, held, words, pictures, note, problem }))
}
