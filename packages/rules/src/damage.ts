import { disturbCast } from './actions.ts'
import { criticalsOn, oddsOnDamage } from './odds.ts'
import type { DamagePart } from './moments.ts'
import { touchGround } from './ground.ts'
import { keyOf, squaresOf } from './space.ts'
import type { Query, World } from './world.ts'

/** What a weapon counts as when it meets damage reduction. */
export function weaponTraits(w: World, weapon: string | null, source: string): string[] {
  if (!weapon) return []
  const traits: string[] = []
  const item = w.state.items[weapon]
  if (item) {
    if (item.enhancement > 0) traits.push('magic')
    if (item.enhancement >= 3) traits.push('silver', 'cold-iron')
    if (item.enhancement >= 4) traits.push('adamantine')
    if (item.enhancement >= 5) traits.push('good', 'evil', 'lawful', 'chaotic')
    traits.push(...(w.content.item(item.base).weapon?.material ?? []))
  }
  for (const active of w.actives(source)) {
    if ((active.item !== null && active.item !== weapon) || !w.holds(active.feature.when, active, { weapon })) continue
    for (const tag of active.feature.tags) if (tag.startsWith('counts-as-')) traits.push(tag.slice('counts-as-'.length))
  }
  return traits
}

/** What damage of these types is to somebody, before anything is rolled: whether it hurts at all, or heals one hit point for every `per` points. */
export function damageFate(w: World, target: string, types: readonly string[], query: Query = {}, ignoresImmunity = false): { fate: 'hurts' | 'heals' | 'harmless' | 'immune'; per: number } {
  const undead = Boolean(w.rule(target, 'heals-from-negative'))
  if (types[0] === 'negative' && undead) return { fate: 'heals', per: 1 }
  const per = Number(w.rule(target, `heals-from.${types[0]}`, query))
  if (per > 0) return { fate: 'heals', per }
  if (types[0] === 'positive' && !undead) return { fate: 'harmless', per: 1 }
  return { fate: !ignoresImmunity && types.every((type) => w.rule(target, `immune.${type}`, query)) ? 'immune' : 'hurts', per: 1 }
}
export function dealDamage(w: World, options: { target: string; source: string; parts: DamagePart[]; tags?: string[]; weapon?: string | null; critical?: boolean; half?: boolean; /** False: it leaves the ground alone, or whoever does it says what it touches. */ touches?: boolean }): number {
  w.mustWrite('damage')
  const { target, source, tags = [], weapon = null, critical = false } = options
  const creature = w.creature(target)
  if (creature.dead || w.gaveUp(target)) return 0
  const query = { tags, weapon: weapon ?? undefined, target: source }
  const attack = { tags, weapon: weapon ?? undefined, target }
  const built = w.emit('damage.building', { source, target, parts: options.parts.map((p) => ({ ...p })), tags, weapon, critical })
  const reducing = w.emit('damage.reducing', { target, source, parts: built.parts, tags, weapon, bypass: weaponTraits(w, weapon, source) })
  const { bypass } = reducing
  const ignoresImmunity = Boolean(w.rule(source, 'ignores-immunity', attack))
  const ignoresResistance = Boolean(w.rule(source, 'ignores-resistance', attack))
  const incorporeal = Boolean(w.rule(target, 'incorporeal')) && !w.rule(source, 'ghost-touch', attack)
  const resisted = new Map<string, number>()
  let healing = 0

  const rows = reducing.parts.filter((p) => p.amount > 0).map((part) => {
    const types = [part.type, ...(part.alsoTypes ?? [])]
    let taken = part.amount
    let note: string | undefined
    if (options.half) (taken = Math.floor(taken / 2), note = 'half of it')
    const { fate, per } = damageFate(w, target, types, query, ignoresImmunity)
    if (fate === 'heals') {
      healing += Math.floor(taken / per)
      return { part, types, taken: 0, note: 'heals' }
    }
    if (fate === 'harmless') return { part, types, taken: 0, note: 'harmless' }
    if (part.precision && w.rule(target, 'precision-immune')) return { part, types, taken: 0, note: 'no vital spots' }
    if (fate === 'immune') return { part, types, taken: 0, note: 'immune' }
    if (incorporeal && part.type !== 'force') {
      const mundane = w.content.isPhysical(part.type) && !bypass.includes('magic') && !tags.includes('spell')
      taken = mundane ? 0 : Math.floor(taken / 2)
      note = 'incorporeal'
    }
    if (types.some((type) => w.rule(target, `vulnerable.${type}`, query))) {
      taken = Math.floor(taken * 1.5)
      note = 'vulnerable'
    }
    if (!w.content.isPhysical(part.type) && !ignoresResistance) {
      const left = resisted.get(part.type) ?? highest(w, target, `resist.${part.type}`)
      const stopped = Math.min(left, taken)
      resisted.set(part.type, left - stopped)
      if (stopped > 0) note = `resists ${stopped}`
      taken -= stopped
    }
    return { part, types, taken, note }
  })

  // Damage reduction works on the physical damage of the whole attack; only the best one counts.
  const physical = rows.filter((row) => w.content.isPhysical(row.part.type) && row.taken > 0)
  if (physical.length > 0 && !tags.includes('spell') && !w.rule(source, 'ignores-reduction', attack)) {
    const attackTypes = new Set(physical.flatMap((row) => row.types as string[]))
    let reduction = 0
    for (const active of w.actives(target)) {
      if (!w.holds(active.feature.when, active, query)) continue
      for (const { amount, bypass: needs } of active.feature.reductions) {
        if (!needs.some((need) => bypass.includes(need) || attackTypes.has(need))) reduction = Math.max(reduction, w.value(amount, active, query))
      }
    }
    for (const row of physical) {
      const stopped = Math.min(reduction, row.taken)
      reduction -= stopped
      row.taken -= stopped
      if (stopped > 0) row.note = `reduced by ${stopped}`
    }
  }

  let amount = rows.reduce((sum, row) => sum + row.taken, 0)
  const typesTaken = [...new Set(rows.filter((r) => r.taken > 0).flatMap((r) => r.types))]
  if (amount > 0) amount = Math.max(0, Math.floor(w.emit('damage.taking', { target, source, amount, types: typesTaken, tags, weapon }).amount))
  // By the odds last of all: whoever takes a share of it for somebody else has it eased once, not twice.
  const written = amount
  if (amount > 0 && w.state.odds) {
    const all = rows.reduce((sum, row) => sum + row.taken, 0)
    const added = critical && criticalsOn(w, target) === 'half' && all > 0 ? rows.reduce((sum, { taken, part }) => sum + taken * (part.extra ?? 0), 0) / all / 2 : 0
    amount = Math.max(1, Math.floor(amount * (1 - added) * oddsOnDamage(w, target) + 1e-9))
  }
  const fromTemporary = Math.min(creature.temporary, amount)
  creature.temporary -= fromTemporary
  creature.damage += amount - fromTemporary
  w.run.damageTaken[target] = (w.run.damageTaken[target] ?? 0) + amount
  if (healing > 0) w.heal(target, healing, source)
  w.log({
    type: 'damage', target, source, amount, taken: amount - fromTemporary, hp: w.hp(target), critical,
    parts: rows.map(({ part, taken, note }) => ({ label: part.label, type: part.type, rolled: part.amount, taken, ...(note ? { note } : {}), ...(part.work ? { work: part.work } : {}), ...(part.plus ? { plus: part.plus } : {}) })),
    ...(amount === written ? {} : { eased: { from: written, to: amount } }),
  })
  if (amount > 0) {
    creature.stable = false
    delete creature.tended
    w.emit('damage.dealt', { target, source, amount, types: typesTaken, tags, weapon })
  }
  w.checkDown(target, source, weapon)
  if (amount > 0) disturbCast(w, target, amount)
  // A burning arrow sets fire to what its target stands in.
  if (options.touches !== false && !tags.includes('ground') && Object.keys(w.state.zones).length > 0 && w.state.encounter?.positions[target]) {
    const squares = squaresOf(w, target).map(keyOf)
    for (const type of new Set(rows.map((r) => r.part.type))) touchGround(w, { type, squares, by: source, amount: rows.reduce((sum, r) => sum + (r.part.type === type ? r.part.amount : 0), 0), spared: [target] })
  }
  return amount
}

/** Resistances don't add up: the best one counts. */
export function highest(w: World, id: string, stat: string, query = {}): number {
  return Math.max(0, ...w.modifiers(id, stat, query).map((part) => part.value))
}
