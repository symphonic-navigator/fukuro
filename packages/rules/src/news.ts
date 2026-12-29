// What a question about a reaction tells: what is happening, to whom, and how bad it will be. Only what the side that is asked can know.
import { goalOfSave, previewSave, tagsOf } from './actions.ts'
import { averageHit, previewAttack } from './combat.ts'
import { parseDice } from './expr.ts'
import { facesOf, goodFaces } from './faces.ts'
import type { Moment, Moments } from './moments.ts'
import type { Action, Json, Reaction } from './schema.ts'
import type { World } from './world.ts'

/** Somebody who is about to suffer. `harm`: hit points on average. `saves`: their chance to resist in percent, or null. */
export type Victim = { who: string; harm: number; saves: number | null }
/** For the window. Everything in it is a sentence without a full stop, or empty. */
export type News = { cause: string | null; sub: string; seen: string; effect: string; victims: Victim[] }
const quiet: News = { cause: null, sub: '', seen: '', effect: '', victims: [] }

const DOES: Record<Moments['opportunity.given']['reason'], string> = { moving: 'runs past', casting: 'casts a spell', shooting: 'shoots', maneuver: 'tries a maneuver', 'standing-up': 'stands up', item: 'handles something', opening: 'leaves an opening' }
const COMES: Record<string, string> = { 'enemy-approaches': 'comes close', 'enemy-casts': 'casts a spell', 'enemy-attacks': 'attacks' }

type Teller<M extends Moment> = (w: World, event: Moments[M], side: string) => { prompt: string; news: News }
const TELLERS: { [M in Moment]?: Teller<M> } = {
  'opportunity.given': (w, e) => ({ prompt: `${w.name(e.provoker)} ${DOES[e.reason]}`, news: { ...quiet, cause: e.provoker } }),
  'ready.triggered': (w, e) => ({ prompt: `${w.name(e.cause)} ${COMES[e.trigger] ?? 'does what you have waited for'}`, news: { ...quiet, cause: e.cause } }),
  'attack.hit': (w, e) => {
    const spell = e.weapon.startsWith('action.') ? w.content.action(e.weapon) : null
    const preview = spell ? null : previewAttack(w, { attacker: e.attacker, target: e.target, slot: { weapon: e.weapon, label: '', penalty: 0, offHand: false }, tags: e.tags })
    const harm = Math.floor(preview ? averageHit(w, e.attacker, e.target, preview, e.weapon) * (e.critical ? preview.profile.crit[1] : 1) : averageDamageOf(w, spell!, e.attacker, w.stat(e.attacker, 'caster-level').total) * (e.critical ? 2 : 1))
    return {
      prompt: `${w.name(e.attacker)} hits ${w.name(e.target)} with ${spell?.name ?? preview!.profile.name}`,
      news: { ...quiet, cause: e.attacker, sub: `${e.total} against armor class ${e.ac}${e.critical ? ', a critical hit' : ''}`, effect: harm > 0 ? `${harm} damage on average` : '', victims: [{ who: e.target, harm, saves: null }] },
    }
  },
  'spell.countering': (w, e, side) => {
    const tries = e.seen.filter((it) => it.side === side)
    const best = tries.find((it) => it.success) ?? tries.toSorted((a, b) => b.natural + b.bonus - a.natural - a.bonus)[0]
    const skill = best ? (w.content.skill(best.skill)?.name ?? best.skill) : ''
    if (!best?.success) return { prompt: `${w.name(e.caster)} casts something`, news: { ...quiet, cause: e.caster, sub: best ? `${w.name(best.who)} does not recognise it` : 'Nobody recognises it', seen: best ? `${skill} ${best.natural} + ${best.bonus}` : '', effect: 'What it will do, nobody here knows' } }
    const action = w.content.action(e.spell)
    const harm = averageDamageOf(w, action, e.caster, e.casterLevel)
    const p = { actor: e.caster, action, casterLevel: e.casterLevel, dc: e.dc }
    const victims = e.targets.filter((id) => w.sideOf(id) === side).map((who): Victim => {
      const save = previewSave(w, p, who, tagsOf(action))
      return { who, harm: Math.floor(harm), saves: save ? goodFaces(facesOf(save.roll)) * 5 : null }
    })
    const { save } = action
    const dice = action.damage.map((d) => `${d.dice ? `${timesOf(w, d, e.caster, e.casterLevel)}${d.dice.replace(/^1(?=d)/, '')}` : ''} ${d.type}`.trim()).join(' and ')
    const saving = save && !save.harmless ? `${{ fort: 'Fortitude', ref: 'Reflex', will: 'Will' }[save.type]} save of ${goalOfSave(w, p, victims[0]?.who ?? e.caster)} ${{ half: 'halves it', negates: 'undoes it' }[save.effect as string] ?? 'eases it'}` : ''
    return {
      prompt: `${w.name(e.caster)} casts ${action.name}`,
      news: {
        cause: e.caster, sub: `Level ${e.level}${action.spell ? `, ${(w.content.school(action.spell.school)?.name ?? action.spell.school).toLowerCase()}` : ''}`,
        seen: `${w.name(best.who)} knows it: ${skill} ${best.natural} + ${best.bonus}, ${best.dc} needed`,
        effect: [harm > 0 ? `${dice}, ${Math.floor(harm)} on average` : (action.text ?? ''), saving && `A ${saving}`].filter(Boolean).join('. ').replace(/\.\. /, '. ').replace(/\.$/, ''), victims,
      },
    }
  },
  'roll.after': (w, e) => ({ prompt: `${w.name(e.roller)} rolls a ${e.natural}`, news: { ...quiet, cause: e.roller } }),
}
export function newsOf<M extends Moment>(w: World, moment: M, event: Moments[M], reaction: Reaction, side: string): { prompt: string; about: Record<string, Json> } {
  const { prompt, news } = (TELLERS[moment] as Teller<M> | undefined)?.(w, event, side) ?? { prompt: reaction.cue, news: quiet }
  return { prompt, about: news as unknown as Record<string, Json> }
}

const timesOf = (w: World, d: Action['damage'][number], actor: string, casterLevel: number): number => (d.times === undefined ? 1 : w.value(d.times, undefined, { casterLevel }, actor))
/** What an action can do to one creature: the least, the most and the average, before saves and resistances. Without a target every part counts. One of several rays or missiles. */
export function damageSpan(w: World, action: Action, actor: string, casterLevel: number, target: string | null = null): { least: number; most: number; average: number } | null {
  const parts = target === null ? action.damage : action.damage.filter((d) => (d.only.length === 0 || w.is(target, d.only)) && !w.is(target, d.except))
  if (parts.length === 0) return null
  const span = { least: 0, most: 0, average: 0 }
  for (const d of parts) {
    const added = w.value(d.bonus ?? 0, undefined, { casterLevel }, actor)
    const { count, sides, bonus } = d.dice ? parseDice(d.dice) : { count: 0, sides: 0, bonus: 0 }
    const times = d.dice ? timesOf(w, d, actor, casterLevel) : 0
    span.least += (count + bonus) * times + added
    span.most += (count * sides + bonus) * times + added
    span.average += ((count * (sides + 1)) / 2 + bonus) * times + added
  }
  return span
}
/** What an action does to one creature on average, before saves and resistances. */
export function averageDamageOf(w: World, action: Action, actor: string, casterLevel: number): number {
  return action.damage.reduce((sum, d) => {
    if (!d.dice) return sum + w.value(d.bonus ?? 0, undefined, { casterLevel }, actor)
    const { count, sides, bonus } = parseDice(d.dice)
    return sum + ((count * (sides + 1)) / 2 + bonus) * timesOf(w, d, actor, casterLevel) + w.value(d.bonus ?? 0, undefined, { casterLevel }, actor)
  }, 0)
}
