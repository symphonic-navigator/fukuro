// What the pages of the book are given: data ready to be shown, and orders. Ours and those of a game get it from here, so that both stay the same.
// To hand another page over: docs/cookbook/hand-a-page-over.md
import { BEAST_ORDERS, morningWords, nextOf, timesBeaten, withParts, type NoteToRead } from '@fukuro/crpg'
import type { FoundNote, Hero, MapMark, PageOf, Pages, Person, Quest } from '@fukuro/game'
import type { GameState } from '@fukuro/rules'
import { isGlyph, type GlyphName } from '@fukuro/ui'
import { jump, isJoined } from '../game/book.ts'
import type { MapMark as Mark } from '../story/atlas.ts'
import type { Tale } from '../story/tale.ts'
import { content, type Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { beastOf } from './beast.ts'
import { companionsOf } from './companions.ts'
import { formationOf } from './formation.ts'
import { gearOf } from './gear.ts'
import { featsOf } from './feats.ts'
import { potionsOf } from './potions.ts'
import { groundsPageOf } from './grounds.ts'
import { preparationsOf, readyOf } from './preparing.ts'
import { levelsSheet } from './levels.ts'
import { qualitySheet } from './quality.ts'
import { replayOf } from './replay.ts'
import { reactionsSheet } from './reactions.ts'
import { heroPageOf, masterOf, whatOf } from './hero.ts'
import { bannerOf, dreamOf, barOf, facesOf, logOf, minimapOf, momentOf, newsOf, questOf, turnsOf } from './screen.ts'
import { scoreOf } from './score.ts'
import { skillsOf } from './skills.ts'
import { spellsOf } from './spells.ts'
import { talkOf } from './talk.ts'
import { waresOf } from './wares.ts'

export function heroOf(state: GameState, person: Person, along: boolean): Hero {
  const { dead, effects } = personOf(state, person.id)
  return { ...person, dead, along, goesWith: masterOf(state, person.id), effects, ...whatOf(state, content, person.id) }
}
/** Everybody who belongs to the player, those along first. Without a story these are the heroes of the fight. */
export function partyOf({ tale, desk, session, backstage }: Studio): Hero[] {
  const { shown } = session!.snapshot
  const people = new Map(backstage.everybody().map((it) => [it.id, it]))
  const roster = tale?.roster ?? []
  const ids: [string, boolean][] = roster.length > 0 ? roster.map(({ id, as }) => [id, as !== 'reserve']) : desk!.party.map((id) => [id, true])
  return ids.filter(([id]) => people.has(id) && shown.creatures[id]).map(([id, along]) => heroOf(shown, people.get(id)!, along)).sort((a, b) => Number(b.along) - Number(a.along))
}

const SIGNS: Partial<Record<Mark['kind'], GlyphName>> = { goal: 'star', person: 'person', camp: 'flame', passage: 'way', pile: 'bag', secret: 'eye', pin: 'pin' }
const KINDS: Record<Mark['kind'], string> = { goal: 'A quest goes on here', hero: 'One of you', person: 'Somebody you know of', object: '', camp: 'A place to rest', place: '', secret: 'You have found this', pile: 'Things on the ground', story: 'Worth a look', passage: 'The way to another place', landmark: '', pin: 'Your own waypoint' }
/** The name of a mark, for the page and for the land. */
export const idOf = ({ kind, key }: Mark): string => `${kind} ${key}`

/** A mark of the map, as a page gets it. */
export function markFor(tale: Tale, mark: Mark): MapMark {
  const quest = mark.quest === null ? undefined : tale.journal.find((q) => q.quest === mark.quest)
  return {
    id: idOf(mark), kind: mark.kind, name: mark.name, words: mark.note ?? KINDS[mark.kind], glyph: mark.kind === 'landmark' ? (mark.sign && isGlyph(mark.sign) ? mark.sign : 'pin') : SIGNS[mark.kind] ?? null,
    at: { x: mark.at.x, y: mark.at.y }, hero: mark.kind === 'hero' ? mark.key : null, leads: mark.kind === 'hero' && mark.key === tale.leader, quest: quest ? { id: quest.quest, name: quest.name, followed: tale.follows(quest.quest) } : null,
    followed: mark.kind === 'pin' && tale.followedPin?.id === mark.key,
  }
}

/** One of the party. Whoever fights along without belonging to it is found as well. */
const oneOf = ({ session, backstage }: Studio, party: readonly Hero[], id: string): Hero => party.find((it) => it.id === id) ?? heroOf(session!.snapshot.shown, backstage.everybody().find((it) => it.id === id)!, true)

const toRead = ({ item, name, text, place, day, read, held }: NoteToRead): FoundNote => ({ id: item, name, text, place, day, read, held })

const SHEETS: { [Id in keyof Pages]: (studio: Studio, party: readonly Hero[]) => Pages[Id] } = {
  journal(studio) {
    const tale = studio.tale!
    const { journal, following, questGoals } = tale
    const quests = journal.map((q): Quest => ({
      id: q.quest, name: q.name, main: q.main, status: q.status as Quest['status'], text: q.text, because: q.because, objectives: q.objectives.map(({ id, text, status, optional }) => ({ id, text, status, optional })),
      partOf: q.partOf ?? null, before: q.before ?? null, next: nextOf(q, journal), placed: withParts(q, journal).some((it) => questGoals.some((g) => g.quest === it.quest)),
    }))
    const first = (a: Quest, b: Quest) => Number(b.status === 'active') - Number(a.status === 'active') || Number(b.main) - Number(a.main)
    const behind = (it: Quest): Quest[] => [it, ...quests.filter((q) => q.partOf === it.id).sort(first).flatMap(behind)]
    return {
      data: { quests: quests.filter((q) => q.partOf === null).sort(first).flatMap(behind), notes: tale.notes.map(toRead), following: following?.quest ?? null, canShow: !tale.fighting },
      orders: { follow: (quest) => tale.followQuest(quest), show: (quest) => { if (jump(studio, 'map')) tale.showOnMap(quest) }, read: (note) => tale.readNote(note) },
    }
  },
  library({ tale: open }) {
    const tale = open!
    return { data: { acts: tale.library.map(({ id, name, notes }) => ({ id, name, documents: notes.map(toRead) })) }, orders: { read: (note) => tale.readNote(note) } }
  },
  map(studio, party) {
    const tale = studio.tale!
    const map = tale.map!
    const { chosen, place, floor, map: { floors, size } } = map
    const { leader } = tale
    const markOf = (mark: Mark) => markFor(tale, mark)
    const [to, from] = [chosen?.at ?? place, leader === null ? undefined : tale.places[leader]]
    return {
      data: { name: tale.scene.name, floors: floors.map((f) => f.name), floor, size, marks: map.marks.map(markOf), picked: chosen && markOf(chosen), spot: place, feet: to && from ? Math.round(Math.hypot(to.x - from.x, to.y - from.y)) * 5 : null, then: tale.mapDeed ? (tale.mapDeed.do === 'talk' ? 'talk' : 'look') : null, pinned: tale.pinHere !== null, journal: isJoined(studio) ? SHEETS.journal(studio, party).data : null },
      orders: { pick: (id) => map.choose(map.marks.find((it) => idOf(it) === id) ?? null), point: (x, y) => map.point(x, y), turnTo: (to) => map.turnTo(to), walk: () => void tale.goOnMap(), follow: () => tale.followMark(), pin: () => tale.togglePin(), journal: { follow: (quest) => tale.followQuest(quest), show: (quest) => tale.showOnMap(quest), read: (note) => tale.readNote(note) } },
    }
  },
  hero: (studio, party) => heroPageOf(studio, oneOf(studio, party, studio.desk!.selected!)),
  party: (studio, party) => facesOf(studio, studio.desk!.party.map((id) => oneOf(studio, party, id))),
  bar: (studio, party) => barOf(studio, oneOf(studio, party, studio.desk!.selected!)),
  turns: turnsOf,
  score: scoreOf,
  quest: questOf,
  minimap: minimapOf,
  log: logOf,
  news: newsOf,
  moment: momentOf,
  banner: bannerOf,
  dream: dreamOf,
  gear: gearOf,
  potions: potionsOf,
  feats: featsOf,
  goods: waresOf,
  talk: talkOf,
  skills: skillsOf,
  spells: spellsOf,
  preparations: preparationsOf,
  ready: readyOf,
  reactions: reactionsSheet,
  difficulty: levelsSheet,
  quality: qualitySheet,
  replay: replayOf,
  bestiary({ desk, session }) {
    const { bestiary } = desk!
    const { shown } = session!.snapshot
    const { chapters, now, beside, group, order, show } = bestiary
    const other = beside === now?.page.key ? null : bestiary.pageOf(beside)
    return {
      data: {
        groups: chapters.map(({ title, beasts }) => ({ title, beasts: beasts.map((b) => ({ id: b.id, name: b.name, beaten: timesBeaten(b), versions: b.versions.map((v) => beastOf(shown, content, v)) })) })),
        now: now && { id: now.beast.id, key: now.page.key }, beside, other: other && beastOf(shown, content, other), met: bestiary.beasts.length, group, order, direction: BEAST_ORDERS[order].words, show,
      },
      orders: {
        choose: (id) => bestiary.choose(id), version: (key) => bestiary.version(key), turnVersion: (by) => bestiary.turnVersion(by), turnGroup: (by) => bestiary.turnGroup(by), turnOrder: (by) => bestiary.turnOrder(by), turnShow: (by) => bestiary.turnShow(by),
        pin: (key) => bestiary.pin(key), read: (key) => bestiary.read(key),
      },
    }
  },
  grounds: groundsPageOf,
  formation: formationOf,
  companions: companionsOf,
  camp({ tale: open }, party) {
    const tale = open!
    const { roster } = tale
    const { supper, restProblem, nightHere: here } = tale
    const boon = here.boon && content.feature(here.boon.feature)
    const tonight = restProblem !== null ? [] : tale.tonight.map((it) => ({ id: it.id, name: tale.nameOf(it.id), words: morningWords(it) }))
    const wanting = tale.wanting.filter((w, i, all) => all.findIndex((other) => other.id === w.id) === i)
    return {
      data: { people: party.map((p) => ({ ...p, because: roster.find((c) => c.id === p.id)?.because ?? null })), wanting: wanting.map((w) => ({ key: w.dialogue, id: w.id, name: tale.nameOf(w.id), near: w.beside, plays: tale.speakUp.find((s) => s.id === w.id)?.at ?? null })), noSwap: tale.swapProblem, noRest: restProblem, tonight: tonight.filter((it) => it.words !== ''),
        rations: supper && { name: content.item(supper.item).name, have: supper.have, people: restProblem !== null ? [] : supper.people.map((p) => ({ ...p, name: tale.nameOf(p.id), words: tonight.find((it) => it.id === p.id)?.words ?? '' })) },
        place: { camp: here.camp === null ? null : tale.camps.find((c) => c.key === here.camp)?.name ?? null, risk: tale.hasRaids ? here.risk : null, supplies: tale.deps.settings?.rations ? here.supplies : null, boon: boon ? { name: boon.name, text: boon.text ?? '', hours: here.boon!.hours } : null },
        canVisit: tale.mayVisit, visiting: tale.visiting },
      orders: { swap: (id) => tale.swap(id), rest: () => tale.rest(), feed: (id) => tale.feed(id), talk: (key) => tale.hearOut(key), visit: (on) => tale.visit(on) },
    }
  },
}
/** A page we have not handed over yet gets nothing of its own. */
export const sheetOf = (studio: Studio, id: string, party: readonly Hero[]): PageOf<string> =>
  (Object.hasOwn(SHEETS, id) ? SHEETS[id as keyof Pages](studio, party) : { data: {}, orders: {} }) as PageOf<string>
