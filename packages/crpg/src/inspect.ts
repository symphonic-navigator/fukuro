// What does not work in a scene that can be read: rooms nobody gets to, places nobody can use, plans that speak of nobody.
// Faults are mistakes. Hints can be meant that way.
import { canBeJudged, dialProblem } from '@fukuro/mind'
import { bareId, look, TRAP_STATES } from '@fukuro/rules'
import { CELLS, findWay, netOf, type Location } from '@fukuro/world'
import type { Atlas } from './atlas.ts'
import { somebodyRoams } from './comers.ts'
import { meaningId, squaresOfPlace, squaresWith, whoIs } from './fixtures.ts'
import { standIn } from './ground.ts'
import { findOrders, type FightScript } from './orders.ts'
import { paramFaults } from './params.ts'
import { nameOfObject, walkerOf } from './run.ts'
import { type SceneObject, type When } from './scene.ts'
import { tableOf } from './minds.ts'
import { isFoe } from './sides.ts'
import { dangerGaps, saysDanger } from './territories.ts'

/** `code` is for programs, `text` for people. `where` is the way through the file, such as "places.nest". */
export interface Finding { severity: 'fault' | 'hint'; code: string; where: string; text: string }
const STATES: Record<SceneObject['kind'], readonly string[]> = { door: ['open', 'closed', 'locked'], trapdoor: ['open', 'closed', 'locked'], chest: ['open', 'closed', 'locked'], lever: ['up', 'down'], barrel: ['ready', 'broken'], device: ['ready', 'broken'] }
/** Fewer squares than this are a corner behind a barrel, and no room. */
const ROOM = 4
const among = (known: readonly string[]) => (known.length > 0 ? ` There are: ${known.join(', ')}.` : ' There are none yet.')

export function inspectScene(atlas: Atlas, more: { scripts?: readonly FightScript[] } = {}): Finding[] {
  const { scene, ground, content } = atlas
  const { world, deps } = atlas.running
  const found: Finding[] = []
  const say = (severity: Finding['severity'], code: string, where: string, text: string) => found.push({ severity, code, where, text })
  const people = scene.creatures.map((c) => c.key)
  const groups = scene.groups.map((g) => g.key)
  const objects = new Map(scene.objects.map((o) => [o.key, o]))
  // What levers, items and fights can set: objects and traps.
  const settable = new Map<string, { kind: string; states: readonly string[] }>([...scene.objects.map((o) => [o.key, { kind: o.kind, states: STATES[o.kind] }] as const), ...scene.traps.map((t) => [t.key, { kind: 'trap', states: TRAP_STATES }] as const)])
  const places = new Map(scene.places.map((p) => [p.key, p]))
  const secrets = scene.secrets.map((s) => s.key)
  const known = [...people, ...groups]

  for (const [list, keys] of Object.entries({ objects: scene.objects.map((o) => o.key), places: [...scene.places.map((p) => p.key)], patrols: scene.patrols.map((p) => p.key), groups, traps: scene.traps.map((t) => t.key), fights: scene.fights.map((f) => f.key), secrets })) {
    for (const key of new Set(keys.filter((k, i) => keys.indexOf(k) !== i))) say('fault', 'same-key', `${list}.${key}`, `Two of the ${list} have the key "${key}".`)
  }
  for (const key of groups) if (people.includes(key)) say('fault', 'same-key', `groups.${key}`, `The group "${key}" has the key of a creature. Nobody knows which of them is meant.`)

  // ---- who gets where ----
  // Whatever has a lock that can be opened will be opened some time.
  const keys = scene.objects.filter((o) => o['key-item'] !== undefined || o.dc !== undefined || scene.objects.some((l) => [...(l.kind === 'lever' ? l.does : []), ...(l['with-item']?.does ?? [])].some((d) => d.set === o.key))).map((o) => o.key)
  const now = { objects: atlas.objects }
  const party = atlas.entrance
  const walker = (key: string) => walkerOf(world.game, content, world.ids[key]!, { keys, opens: true })
  const rooms = netOf(ground).roomOf
  if (party.length > 0) {
    const reached = atlas.roomsFrom(party, { wide: 2, tight: 1, apart: 2, tall: 5, opens: true, keys, drops: true, careful: 0 })
    const lost = new Map<number, { squares: number; at: Location }>()
    for (const at of squaresWith(ground, atlas.objects).spots.values()) {
      const s = ground.surfaceAt(at)
      const room = s < 0 ? -1 : rooms[s]!
      if (room < 0 || reached.has(room)) continue
      const it = lost.get(room) ?? { squares: 0, at }
      lost.set(room, { ...it, squares: it.squares + 1 })
    }
    for (const { squares, at } of lost.values()) if (squares >= ROOM) say('hint', 'unreachable-room', `at ${Math.floor(at.x)},${Math.floor(at.y)}`, `The party never gets to ${squares} squares around ${Math.floor(at.x)},${Math.floor(at.y)}, ${Math.round(ground.heightAt(at))} ft high. It needs stairs, a door, or a lock with a key or a "dc".`)
  }
  const foes = scene.creatures.filter((c) => world.ids[c.key] && world.places[world.ids[c.key]!] && isFoe(world, deps, world.ids[c.key]!))
  const table = tableOf(scene, world.ids, content)
  const ways = places.size > 0 ? [...places.values()].filter((p) => p.means.map(meaningId).some((m) => content.has(m) && (content.meaning(m).worth['flee'] ?? 0) > 0)) : []
  const edge = (at: Location) => at.x < 1 || at.y < 1 || at.x > ground.width / CELLS - 1 || at.y > ground.height / CELLS - 1
  const edges = [...squaresWith(ground, atlas.objects).spots.values()].filter(edge)
  const dials = look(world.game, content, (w) => new Map(foes.map((c) => [c.key, table.dials(w, world.ids[c.key]!)])))
  for (const { key } of foes) {
    const from = world.places[world.ids[key]!]!
    const size = walker(key)
    const to = party[0]
    if (to && size.wide > 2 && findWay(ground, from, to, now, { ...size, wide: 2, tight: 1, tall: 5 }) && !findWay(ground, from, to, now, size)) say('hint', 'too-narrow', `creatures.${key}`, `"${key}" is too large for the way to the party: something on it is too narrow or too low.`)
    if (!dials.get(key)?.flees) continue
    const can = new Set(atlas.roomsFrom([from], size))
    const into = (at: Location) => { const s = ground.surfaceAt(at); return s >= 0 && can.has(rooms[s]!) }
    if (!edges.some(into) && !ways.some((p) => into(standIn(ground, p)))) say('hint', 'no-way-out', `creatures.${key}`, `"${key}" runs away when its courage fails, but gets neither to the edge of the scene nor to a place that means "escape". It will stand cornered.`)
  }

  // ---- how dangerous it is ----
  if (saysDanger(scene) || scene.territories.length > 0) {
    // By square, whatever floor it is on. Where nobody can walk nobody sleeps either.
    const walked = new Set([...squaresWith(ground, atlas.objects).spots.values()].map((at) => `${Math.floor(at.x)},${Math.floor(at.y)}`))
    for (const gap of dangerGaps(scene)) {
      const open = gap.squares.filter((square) => walked.has(square))
      if (open.length === 0) continue
      const counts = gap.danger === null ? 'Nobody beside it has said it either, so nobody knows who could come.' : `In the game the lowest danger beside it counts: ${gap.danger}.`
      const about = `${open.length} square${open.length === 1 ? '' : 's'} around ${open[Math.floor(open.length / 2)]}`
      say('hint', 'no-danger', gap.territory === null ? `at ${open[0]}` : `territories.${gap.territory}`, gap.territory === null ? `Nobody has said how dangerous it is on ${about}. ${counts}` : `The territory "${gap.territory}" does not say how dangerous it is, on ${about}. ${counts}`)
    }
  }

  scene.ground.forEach((it, i) => {
    if (!content.has(it.ground)) say('fault', 'unknown-ground', `ground.${i}`, `There is no "${it.ground}".${among(content.ofKind('ground').map((g) => g.id))}`)
    if (it.squares.length === 0 && !(it.at && it.size)) say('fault', 'no-squares', `ground.${i}`, `${it.ground} lies nowhere: say "at" and "size", or "squares".`)
  })
  scene.traps.forEach((it) => {
    const where = `traps.${it.key}`
    if (!content.has(it.trap)) say('fault', 'unknown-trap', where, `There is no "${it.trap}".${among(content.ofKind('trap').map((t) => t.id))}`)
    if (it.guards !== undefined && !['chest', 'door'].includes(objects.get(it.guards)?.kind ?? '')) say('fault', 'unknown-object', where, `"${it.key}" guards "${it.guards}", which is no chest and no door here.${among(scene.objects.filter((o) => o.kind === 'chest' || o.kind === 'door').map((o) => o.key))}`)
    if (it.guards === undefined && it.squares.length === 0 && !(it.at && it.size)) say('fault', 'no-squares', where, `"${it.key}" lies nowhere: say "at" and "size", or "squares", or what it "guards".`)
    else if (it.guards === undefined && content.has(it.trap) && (world.game.zones[it.key]?.squares.length ?? 0) === 0) say('fault', 'no-room', where, `"${it.key}" covers no square on which one can walk. The middle of a single square is at .5.`)
    if (secrets.includes(it.key) || objects.has(it.key)) say('fault', 'same-key', where, `The trap "${it.key}" has the key of ${secrets.includes(it.key) ? 'a secret' : 'an object'}. Nobody knows which of them is meant.`)
  })
  if (!content.mood(scene.mood)) say('fault', 'unknown-mood', 'mood', `There is no light "${scene.mood}".${among(content.ofKind('mood').map((it) => bareId(it.id)))}`)

  // ---- places ----
  const names = (where: string, list: readonly string[] | undefined, what: string) => { for (const key of list ?? []) if (!known.includes(key) && key !== 'heroes') say('fault', 'unknown-creature', where, `${what} speaks of "${key}", who is no creature and no group here.${among(known)}`) }
  for (const place of scene.places) {
    const where = `places.${place.key}`
    const what = `The place "${place.key}"`
    for (const m of place.means) if (!content.has(meaningId(m))) say('fault', 'unknown-meaning', where, `${what} is good for "${m}", which nobody has described.${among(content.ofKind('meaning').map((d) => d.id.slice(8)))}`)
    names(where, place.who, what)
    names(where, place.post, what)
    if (place.object !== undefined && !objects.has(place.object)) say('fault', 'unknown-object', where, `${what} belongs to "${place.object}", which is not among the objects.${among([...objects.keys()])}`)
    if (place.shown === 'found' && (place.secret === undefined || !secrets.includes(place.secret))) say('fault', 'unknown-secret', where, `${what} shows once a secret is found, but there is no secret "${place.secret ?? ''}".${among(secrets)}`)
    const { spots } = squaresWith(ground, atlas.objects)
    const squares = squaresOfPlace(ground, atlas.objects, place).filter((key) => spots.has(key))
    if (squares.length === 0) { say('fault', 'no-room', where, `${what} lies where nobody can stand.`); continue }
    if (place['room-for'] > squares.length) say('hint', 'little-room', where, `${what} has room for ${place['room-for']}, but only ${squares.length} square${squares.length === 1 ? '' : 's'}.`)
    const may = whoIs(scene, world.ids, [...(place.post.length > 0 ? place.post : (place.who ?? foes.map((c) => c.key)))]).map((id) => people.find((key) => world.ids[key] === id)!)
    const at = spots.get(squares[0]!)!
    const cannot = may.filter((key) => world.places[world.ids[key]!] && !findWay(ground, world.places[world.ids[key]!]!, at, now, walker(key)))
    if (place.post.length === 0 && may.length > 0 && cannot.length === may.length) say('hint', 'nobody-can-use', where, `${what} is of no use: none of ${may.join(', ')} gets there.`)
    else if (place.post.length > 0 && cannot.length > 0) say('fault', 'post-out-of-reach', where, `${what} is the post of ${cannot.join(', ')}, and there is no way for them to it.`)
  }

  for (const patrol of scene.patrols) for (const place of scene.places) {
    const both = place.post.flatMap((name) => scene.groups.find((g) => g.key === name)?.members ?? [name]).filter((key) => patrol.who.includes(key))
    if (both.length > 0) say('hint', 'post-and-patrol', `patrols.${patrol.key}`, `${both.join(', ')} walk${both.length === 1 ? 's' : ''} the round "${patrol.key}" and ha${both.length === 1 ? 's' : 've'} a post at "${place.key}". Without a fight they walk, in a fight they go to the post.`)
  }

  // ---- nights ----
  const levels = [...scene.nights.flatMap((night, i) => [{ where: `nights.${i + 1}`, says: night }, { where: `nights.${i + 1}.camps`, says: night.camps ?? {} }]), ...scene.territories.flatMap(({ key, nights }) => (nights ? [{ where: `territories.${key}`, says: nights }, { where: `territories.${key}.camps`, says: nights.camps ?? {} }] : [])), ...scene.camps.map((camp) => ({ where: `camps.${camp.key}`, says: camp }))]
  for (const { where, says: { risk = 0, raiders, boon } } of levels) {
    names(where, raiders ?? [], '"raiders"')
    if (risk > 0 && !levels.some((level) => (level.says.raiders ?? []).length > 0) && !somebodyRoams(content, scene)) say('hint', 'nobody-comes', where, 'There is a risk, but nobody who could come. Name creatures or groups in "raiders", or say with "danger" and "tags" what kind of country it is.')
    if (boon && boon !== 'none' && !content.ofKind('feature').some((f) => f.id === boon.feature)) say('fault', 'unknown-feature', where, `A night here gives "${boon.feature}", which is no feature of the rules.`)
  }

  // ---- things ----
  const action = (where: string, what: string, id: string | undefined) => { if (id !== undefined && !(content.has(id) && id.startsWith('action.'))) { say('fault', 'unknown-action', where, `${what} does "${id}", which is no action.`); return false } return id !== undefined }
  for (const object of scene.objects) {
    const where = `objects.${object.key}`
    const what = `"${object.key}"`
    if ('hidden' in object && typeof object.hidden === 'string' && !secrets.includes(object.hidden)) say('fault', 'unknown-secret', where, `${what} is known once "${object.hidden}" is found, which is no secret here.${among(secrets)}`)
    if ((object.kind === 'barrel' || object.kind === 'device') && object.breaks) action(where, `${what}, when it breaks,`, object.breaks.action)
    const { 'key-item': key, 'with-item': put } = object
    for (const item of new Set([key, put?.item])) {
      if (item === undefined) continue
      if (!item.startsWith('item.') || !content.has(item)) { say('fault', 'unknown-item', where, `${what} waits for "${item}", which is no item.`); continue }
      const { fits, price } = content.item(item)
      if (item === key && fits === undefined && price !== undefined) say('hint', 'key-for-sale', where, `The key to ${what} is ${item}, and merchants buy it. Give it "fits: one", or "fits: many" if it shall stay.`)
      if (fits === 'one' && scene.objects.slice(0, scene.objects.indexOf(object)).some((o) => o['key-item'] === item || o['with-item']?.item === item)) say('hint', 'key-for-two', where, `${item} is used up by the first thing it is used on, but ${what} is not the only one that waits for it. Give it "fits: many", or let the party find as many of them.`)
    }
    for (const { set, to } of put?.does ?? []) {
      const other = settable.get(set)
      if (!other) say('fault', 'unknown-object', where, `${what} sets "${set}", which is not among the objects.${among([...settable.keys()])}`)
      else if (!other.states.includes(to)) say('fault', 'no-such-state', where, `${what} sets ${set} to "${to}". A ${other.kind} is ${other.states.join(' or ')}.`)
    }
    if (object.kind === 'lever') for (const { set, to } of object.does) { const other = settable.get(set); if (other && !other.states.includes(to)) say('fault', 'no-such-state', where, `${what} sets ${set} to "${to}". A ${other.kind} is ${other.states.join(' or ')}.`) }
    if (object.kind !== 'lever' && object.kind !== 'device') continue
    if (object.kind === 'device' && object.action === undefined && object.breaks === undefined && put === undefined) say('hint', 'does-nothing', where, `${nameOfObject(object)} ${what} does nothing. Give it an "action", or make it a prop.`)
    if (action(where, what, object.action) && object.worth === undefined && !canBeJudged(content.action(object.action!), { content })) say('hint', 'cannot-be-judged', where, `No mind can tell what ${what} is good for. Give it a "worth", in hit points.`)
    if (object.target && (object.target[0] < 0 || object.target[1] < 0 || object.target[0] > scene.size[0] || object.target[1] > scene.size[1])) say('fault', 'outside', where, `${what} aims outside of the scene.`)
  }

  // ---- plans for fights ----
  for (const fight of scene.fights) {
    const here = `fights.${fight.key}`
    names(here, fight.with, `The plan "${fight.key}"`)
    const happens = new Set([...fight.events.flatMap((e, i) => e.key ?? `event-${i + 1}`), ...fight.phases.map((p) => p.key), ...fight.goals.map((g, i) => g.key ?? `goal-${i + 1}`)])
    const all = new Set(scene.fights.flatMap((f) => [...f.events, ...f.phases, ...f.goals].flatMap((it) => (it.key === undefined ? [] : [`${f.key}:${it.key}`]))))
    const when = (q: When, where: string): void => {
      if (q.health) names(where, [q.health.of], '"health"')
      if (q.fallen !== undefined) names(where, [typeof q.fallen === 'object' && !Array.isArray(q.fallen) ? q.fallen.of : q.fallen].flat(), '"fallen"')
      if (q.enters) { names(where, [q.enters.who].flat(), '"enters"'); if (!places.has(q.enters.place)) say('fault', 'unknown-place', where, `"enters" speaks of the place "${q.enters.place}".${among([...places.keys()])}`) }
      for (const [asks, work] of [['done', q.done], ['begun', q.begun]] as const) if (work) {
        const thing = objects.get(work.what)
        const slow = (id: string | undefined) => id !== undefined && content.has(id) && id.startsWith('action.') && ((content.action(id).rounds ?? 1) > 1 || content.action(id).cost === '1-round')
        if (thing ? asks === 'begun' && !('cost' in thing && thing.cost === '1-round') : content.has(work.what) && work.what.startsWith('action.') && !slow(work.what)) say('fault', 'never-happens', where, `"${asks}" waits for "${work.what}", which is over in the same moment. ${thing ? 'Ask with "done", or give it the cost "1-round".' : 'Only actions that take a round or more are kept in mind.'}`)
 if (work.who !== undefined) names(where, [work.who], '"done"'); if (!objects.has(work.what) && !content.has(work.what)) say('fault', 'unknown-work', where, `Nobody can do "${work.what}": it is neither an object here nor an action.`) }
      if (q.object) { const o = objects.get(q.object.key); if (!o) say('fault', 'unknown-object', where, `"object" speaks of "${q.object.key}".${among([...objects.keys()])}`); else if (!STATES[o.kind].includes(q.object.is)) say('fault', 'no-such-state', where, `${q.object.key} is never "${q.object.is}". A ${o.kind} is ${STATES[o.kind].join(' or ')}.`) }
      if (q.happened !== undefined && !(q.happened.includes(':') ? all : happens).has(q.happened)) say('fault', 'never-happens', where, `It waits for "${q.happened}", which no event, phase or goal is called.${among([...happens])}`)
      q.any?.forEach((it) => when(it, where))
      if (q.not) when(q.not, where)
    }
    fight.events.forEach((event, i) => {
      const where = `${here}.events.${event.key ?? i + 1}`
      when(event.when, where)
      for (const deed of event.do) {
        if ('enter' in deed) {
          names(where, deed.enter, '"enter"')
          if (deed.at !== undefined && !places.has(deed.at)) say('fault', 'unknown-place', where, `They enter at "${deed.at}", which is no place here.${among([...places.keys()])}`)
          for (const key of deed.enter.flatMap((name) => scene.groups.find((g) => g.key === name)?.members ?? [name])) { const c = scene.creatures.find((it) => it.key === key); if (c && !c.away && !c.reserve) say('hint', 'already-here', where, `"${key}" comes into the fight later, but stands in the scene from the beginning. "away: true" keeps them out until then.`) }
        }
        if ('say' in deed && deed.who !== undefined) names(where, [deed.who], '"say"')
        if ('set' in deed) { const o = settable.get(deed.set); if (!o) say('fault', 'unknown-object', where, `It sets "${deed.set}", which is not among the objects.${among([...settable.keys()])}`); else if (!o.states.includes(deed.to)) say('fault', 'no-such-state', where, `${deed.set} cannot be "${deed.to}". A ${o.kind} is ${o.states.join(' or ')}.`) }
      }
    })
    for (const phase of fight.phases) {
      const where = `${here}.phases.${phase.key}`
      names(where, [phase.of], `The phase "${phase.key}"`)
      when(phase.when, where)
      for (const id of [...phase.gains, ...phase.loses]) if (!content.has(id)) say('fault', 'unknown-feature', where, `The phase "${phase.key}" changes "${id}", which does not exist.`)
      for (const id of [...(phase.traits ?? []), ...(phase.kind === undefined ? [] : [phase.kind])]) if (!content.has(id)) say('fault', 'unknown-trait', where, `The phase "${phase.key}" asks for "${id}", which does not exist.`)
      for (const [dial, value] of Object.entries(phase.values ?? {})) { const problem = dialProblem(dial, value); if (problem) say('fault', 'bad-setting', where, `The phase "${phase.key}": ${problem}.`) }
    }
    fight.goals.forEach((goal, i) => { when(goal.when, `${here}.goals.${goal.key ?? i + 1}`); if (goal.text === undefined && goal.then !== 'parted') say('hint', 'silent-goal', `${here}.goals.${goal.key ?? i + 1}`, 'Players cannot read this goal. Give it a "text".') })
    fight.orders.forEach((order, i) => {
      const where = `${here}.orders.${i + 1}`
      names(where, [order.who], 'The order')
      if (order.when) when(order.when, where)
      const script = findOrders(order.script, more.scripts)
      if (!script) return say('fault', 'unknown-script', where, `There is no fight script "${order.script}".`)
      for (const text of paramFaults(`The fight script "${order.script}"`, script.params, order.with, people)) say('fault', 'bad-parameter', where, text)
      const uses = order.with['action']
      if (typeof uses === 'string' && uses.startsWith('action.') && !content.has(uses)) say('fault', 'unknown-action', where, `The order asks for "${uses}", which does not exist.`)
    })
  }
  return found
}
