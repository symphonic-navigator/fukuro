// What a save holds and the game does not know any more, because a mod is missing or a definition is gone. It is put aside, and comes back when it is known again.
import type { Content } from './content.ts'
import { BAG, type Aside, type GameState } from './state.ts'

const nothing = (): Aside => ({ creatures: {}, items: {}, instances: {}, feats: [], spells: [] })
const isEmpty = (it: Aside) => Object.values(it).every((all) => Object.keys(all).length === 0)

/** Moves things in both directions. Changes `state`. `lost`: what nobody can do without, so the save cannot be opened. `gone`: what was put aside now, by definition. */
export function sortOut(state: GameState, content: Content): { lost: string[]; gone: string[]; back: string[] } {
  // A feat may have been chosen for something: feature.weapon-focus:item.club.
  const known = (id: string) => content.has(id.split(':')[0]!)
  const [lost, gone, back] = [new Set<string>(), new Set<string>(), new Set<string>()]
  const aside = state.aside ?? nothing()
  const party = new Set(state.party.map((m) => m.creature))

  // First whatever is known again.
  const move = <T>(from: Record<string, T>, to: Record<string, T>, key: string) => { to[key] = from[key]!; delete from[key] }
  for (const [id, it] of Object.entries(aside.creatures)) if (it.definition === null || known(it.definition)) { back.add(it.definition ?? id); move(aside.creatures, state.creatures, id) }
  for (const [id, it] of Object.entries(aside.items)) {
    const holder = it.where.at === 'worn' || it.where.at === 'carried' ? it.where.creature : null
    if (![it.base, ...it.properties].every(known) || (holder !== null && aside.creatures[holder])) continue
    back.add(it.base)
    move(aside.items, state.items, id)
    // Something else may be worn there by now, and whoever had it may be gone.
    const { where } = it
    const taken = where.at === 'worn' && (!known(`slot.${where.slot}`) || Object.values(state.items).some((o) => o !== it && o.where.at === 'worn' && o.where.creature === where.creature && o.where.slot === where.slot))
    if (taken || (where.at === 'in' && !state.containers[where.container]) || (holder !== null && !state.creatures[holder])) it.where = { at: 'in', container: BAG }
  }
  for (const [id, it] of Object.entries(aside.instances)) {
    const bearers = { creature: [state.creatures, aside.creatures], item: [state.items, aside.items], zone: [state.zones, {}] }[it.bearer.kind] as [object, object]
    if (it.bearer.id in bearers[1]) continue
    if (!(it.bearer.id in bearers[0])) delete aside.instances[id]
    else if (known(it.feature)) { back.add(it.feature); move(aside.instances, state.instances, id) }
  }
  aside.feats = aside.feats.filter(({ creature, feat, picked }) => {
    if (!known(feat)) return true
    const c = state.creatures[creature]
    const list = picked ? c?.progressions.find((p) => p.id === picked.class)?.choices[picked.choice] : c?.feats
    if (list && !list.includes(feat)) { list.push(feat); back.add(feat) }
    return false
  })
  aside.spells = aside.spells.filter((it) => {
    if (!known(it.spell)) return true
    const list = state.creatures[it.creature]?.spellbooks[it.class]?.[it.list]
    if (list && !list.includes(it.spell)) { list.push(it.spell); back.add(it.spell) }
    return false
  })

  // Then whatever is not known any more.
  for (const [id, it] of Object.entries(state.creatures)) {
    if (it.definition !== null && !known(it.definition) && !party.has(id) && !state.encounter?.order.some((o) => o.creature === id)) { gone.add(it.definition); move(state.creatures, aside.creatures, id); continue }
    for (const what of [it.definition, it.ancestry, ...it.progressions.flatMap((p) => [p.id, ...p.archetypes])]) if (what !== null && !known(what)) lost.add(what)
    // It stays where it is and works again as soon as the game has it back.
    if (it.background && !known(it.background)) gone.add(it.background)
    for (const feat of it.feats.filter((f) => !known(f))) { gone.add(feat); aside.feats.push({ creature: id, feat }) }
    it.feats = it.feats.filter(known)
    for (const p of it.progressions) for (const [choice, picks] of Object.entries(p.choices)) {
      for (const feat of picks.filter((f) => !known(f))) { gone.add(feat); aside.feats.push({ creature: id, feat, picked: { class: p.id, choice } }) }
      p.choices[choice] = picks.filter(known)
    }
    for (const [name, book] of Object.entries(it.spellbooks)) {
      for (const list of ['known', 'copied'] as const) {
        for (const spell of book[list].filter((s) => !known(s))) { gone.add(spell); aside.spells.push({ creature: id, class: name, list, spell }) }
        book[list] = book[list].filter(known)
      }
      book.prepared = book.prepared.filter((p) => known(p.spell))
    }
  }
  for (const [id, it] of Object.entries(state.items)) {
    const missing = [it.base, ...it.properties].filter((what) => !known(what))
    const holder = it.where.at === 'worn' || it.where.at === 'carried' ? it.where.creature : null
    if (missing.length === 0 && (holder === null || !aside.creatures[holder])) continue
    missing.forEach((what) => gone.add(what))
    move(state.items, aside.items, id)
  }
  // A place to wear something at may be gone too. The thing itself is still there.
  for (const it of Object.values(state.items)) if (it.where.at === 'worn' && !known(`slot.${it.where.slot}`)) it.where = party.has(it.where.creature) ? { at: 'in', container: BAG } : { at: 'carried', creature: it.where.creature }
  for (const [id, it] of Object.entries(state.instances)) {
    const away = it.bearer.kind === 'creature' ? aside.creatures[it.bearer.id] : it.bearer.kind === 'item' ? aside.items[it.bearer.id] : undefined
    if (known(it.feature) && !away) continue
    if (!known(it.feature)) gone.add(it.feature)
    move(state.instances, aside.instances, id)
  }
  // A zone without its effect would lie there forever and do nothing but slow people down.
  for (const [id, it] of Object.entries(aside.instances)) if (it.bearer.kind === 'zone') delete aside.instances[id]
  const alive = new Set(Object.values(state.instances).flatMap((it) => (it.bearer.kind === 'zone' ? [it.bearer.id] : [])))
  for (const id of Object.keys(state.zones)) if (!alive.has(id)) delete state.zones[id]
  if (isEmpty(aside)) delete state.aside
  else state.aside = aside
  return { lost: [...lost].sort(), gone: [...gone].sort(), back: [...back].sort() }
}
