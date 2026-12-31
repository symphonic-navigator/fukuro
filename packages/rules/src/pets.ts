// Companions that come with a feature: an animal, a familiar. They grow with their master, and go when the feature goes.
import { addMonster, assembleProgression, freeId, RAISE_EVERY, splitChoice, syncFeatures, unmet } from './build.ts'
import { placeFor } from './containers.ts'
import { moveItem } from './owed.ts'
import { bareId, type Feature } from './schema.ts'
import type { CreatureState, GameState } from './state.ts'
import type { World } from './world.ts'

export type Pet = CreatureState & { link: { to: string; as: 'pet'; by: string } }
const isPet = (it: CreatureState | undefined): it is Pet => it?.link?.by !== undefined
/** The longest name a player can give a companion. */
export const LONGEST_NAME = 24
/** The companion of this sort, alive or dead. */
export const petOf = ({ creatures }: Pick<GameState, 'creatures'>, master: string, by: string): Pet | undefined => Object.values(creatures).filter(isPet).find(({ link }) => link.to === master && link.by === by)

/** What the features of somebody bring. The first one of a sort counts. */
function broughtTo(w: World, master: string): Map<string, NonNullable<Feature['brings']> & { at: number }> {
  const brought = new Map<string, NonNullable<Feature['brings']> & { at: number }>()
  // Few bring anything, and everybody is asked whenever they are put together.
  if (!Object.values(w.state.instances).some(({ bearer, feature }) => bearer.kind === 'creature' && bearer.id === master && w.content.feature(feature).brings)) return brought
  for (const active of w.actives(master)) {
    const { brings } = active.feature
    if (!brings || active.owner !== master || brought.has(brings.as)) continue
    const at = Math.floor(w.value(brings.level, active, {}, master))
    if (at >= 1) brought.set(brings.as, { ...brings, at })
  }
  for (const [by, { creature, unique }] of [...brought]) if (unique && [...brought].some(([other, it]) => other !== by && it.creature === creature)) brought.delete(by)
  return brought
}

/** Everybody who comes with a feature is there, at the level they should have. Who has lost theirs is gone. */
export function syncPets(w: World, master: string): void {
  const brought = broughtTo(w, master)
  for (const pet of Object.values(w.state.creatures).filter(isPet)) {
    if (pet.link.to === master && brought.get(pet.link.by)?.creature !== pet.definition) letGo(w, pet)
  }
  for (const [by, { creature, class: into, at }] of brought) {
    const pet = petOf(w.state, master, by) ?? w.creature(addMonster(w, creature, { id: freeId(w, `${master} ${by}`), link: { to: master, as: 'pet', by } })) as Pet
    const [entry] = pet.progressions
    if (entry?.id !== into || entry.level !== at) grow(w, pet, into, at)
  }
  followMaster(w, master)
}
/** Companions stand on the side of their master, and whoever moves the master moves them. */
export function followMaster(w: World, master: string): void {
  const { side, controller } = w.creature(master)
  for (const pet of Object.values(w.state.creatures)) if (isPet(pet) && pet.link.to === master && (pet.side !== side || pet.controller !== controller)) { Object.assign(pet, { side, controller }); w.touch() }
}

/** What it wore stays with its master. */
function letGo(w: World, pet: Pet): void {
  if (w.state.encounter?.positions[pet.id]) w.leave(pet.id)
  for (const item of Object.values(w.state.items)) if ((item.where.at === 'worn' || item.where.at === 'carried') && item.where.creature === pet.id) moveItem(w, item.id, placeFor(w, pet.link.to))
  for (const [key, { bearer }] of Object.entries(w.state.instances)) if (bearer.kind === 'creature' && bearer.id === pet.id) delete w.state.instances[key]
  delete w.state.creatures[pet.id]
  w.touch()
}

/**
 * Everything that comes with levels is chosen anew, in the same order each time. So it does not matter by which way it came to its level.
 * Only what the player has picked for the choices of its class stays, as far as the level goes. Each such pick takes the place of a feat it would have picked by itself.
 */
function grow(w: World, pet: Pet, into: string, level: number): void {
  const block = w.content.creature(pet.definition!)
  const { feats = [], skills = [], raise = [] } = block.wishes ?? {}
  const [old] = pet.progressions
  const theirs = old?.id === into ? old.choices : {}
  for (const ability of pet.raised) pet.scores[ability] = (pet.scores[ability] ?? 0) - 1
  Object.assign(pet, { progressions: [{ id: into, level, archetypes: [], choices: {} }], feats: [], raised: [], skills: { ...block.skills } })
  w.touch()
  const [entry] = pet.progressions
  let asked = 0
  for (const [choice, { at }] of Object.entries(assembleProgression(w, pet.id, entry!).choices)) {
    const room = at.filter((n) => n <= level).length
    const kept = (theirs[choice] ?? []).filter((it) => w.content.has(splitChoice(it)[0])).slice(0, room)
    if (kept.length > 0) entry!.choices[choice] = kept
    asked += room
  }
  w.touch()
  syncFeatures(w, pet.id)
  const dice = w.stat(pet.id, 'level').total + pet.negativeLevels
  if (raise.length > 0) for (let i = 0; i < Math.floor(dice / RAISE_EVERY); i++) {
    const ability = raise[Math.min(i, raise.length - 1)]!
    pet.raised.push(ability)
    pet.scores[ability] = (pet.scores[ability] ?? 0) + 1
  }
  if (skills.length > 0) {
    const points = dice * Math.max(1, w.content.progression(into).skillPoints + Math.floor(((pet.scores.int ?? 10) - 10) / 2))
    for (let i = 0; i < Math.min(points, dice * skills.length); i++) { const skill = bareId(skills[i % skills.length]!); pet.skills[skill] = (pet.skills[skill] ?? 0) + 1 }
  }
  w.touch()
  for (let room = Math.ceil(dice / 2) - asked; room > 0; room--) {
    const next = feats.find((feat) => !pet.feats.includes(feat) && !Object.values(entry!.choices).some((picks) => picks.includes(feat)) && unmet(w, pet.id, feat).length === 0)
    if (next === undefined) break
    pet.feats.push(next)
    syncFeatures(w, pet.id)
  }
}

/** Before a night: companions that have died, and may come back, are with their masters again. */
export function returnPets(w: World, sleepers: readonly string[]): void {
  for (const pet of Object.values(w.state.creatures).filter(isPet)) {
    const { to, by } = pet.link
    if (!pet.dead || !sleepers.includes(to) || w.creature(to).dead || broughtTo(w, to).get(by)?.returns !== 'rest') continue
    for (const { id, bearer, source } of Object.values(w.state.instances)) if (bearer.kind === 'creature' && bearer.id === pet.id && source !== 'build') delete w.state.instances[id]
    Object.assign(pet, { dead: false, stable: false, damage: 0, temporary: 0, abilityDamage: {}, negativeLevels: 0 })
    w.touch()
    syncFeatures(w, pet.id)
    w.log({ type: 'returned', who: pet.id, to })
  }
}
