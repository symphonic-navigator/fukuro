// First aid: stopping somebody from bleeding to death by hand, without magic. How it works is content, see `aid` in ActionSchema; which action it is, if any, the game says with setAid().
import { stack, type Part, type Total } from './bonus.ts'
import { atHand } from './containers.ts'
import { chargesOf, spendCharge } from './devices.ts'
import type { Roll } from './faces.ts'
import type { Action } from './schema.ts'
import type { ItemState } from './state.ts'
import type { World } from './world.ts'

type Aid = NonNullable<Action['aid']>

/** The action everybody can help the dying with, or null for none. It counts at once, also in a running fight. */
export function setAid(w: World, action: string | null): void {
  w.mustWrite('set the first aid')
  if (action === (w.state.aid ?? null)) return
  if (action === null) delete w.state.aid
  else w.state.aid = action
  w.touch()
}
/** Why there is nothing to do for this one, or null. */
export function aidNeed(w: World, { ends, spares }: Aid, id: string): string | null {
  if (!w.has(id, 'feature.dying')) return 'is not dying'
  const { stable, tended } = w.creature(id)
  return stable && (tended || !spares) && worsening(w, ends, id).length === 0 ? 'is stable already' : null
}
const worsening = (w: World, ends: readonly string[], id: string): string[] => [...new Set(w.actives(id).filter((it) => it.feature.tags.some((tag) => ends.includes(tag))).map((it) => it.feature.id))]
/** The action, if somebody lies there whom it could help. Animals and mindless creatures do not know how, unless something says that they do. */
export function aidFor(w: World, id: string): string | null {
  const { aid } = w.state
  if (!aid || !w.state.encounter || !w.content.has(aid)) return null
  const action = w.content.action(aid)
  if (!action.aid || (!w.rule(id, 'knows-aid') && (w.creature(id).scores.int === null || w.stat(id, 'score.int').total < 3))) return null
  return w.present().some((other) => other !== id && !w.creature(other).dead && (action.target.who === 'anyone' || w.isAlly(id, other) === (action.target.who === 'allies')) && aidNeed(w, action.aid!, other) === null) ? aid : null
}

const toolOf = (w: World, actor: string, { tools }: Aid): ItemState | null =>
  (tools && atHand(w, actor).filter((item) => w.content.item(item.base).tags.includes(tools.tag)).sort((a, b) => chargesOf(w, a.id) - chargesOf(w, b.id) || (a.id < b.id ? -1 : 1))[0]) ?? null
/** Why this one cannot give it to anybody, or null. */
export function aidProblem(w: World, actor: string, { aid }: Action): string | null {
  return aid ? w.skillProblem(actor, aid.skill, w.value(aid.dc, undefined, {}, actor)) : null
}

/** The roll before it falls, with everything that counts. A 20 is no success of its own, and a 1 no failure. */
export function previewAid(w: World, actor: string, aid: Aid, target: string): { roll: Roll; parts: Total['parts']; extra: Part[]; tool: ItemState | null } {
  const tool = toolOf(w, actor, aid)
  const value = tool && aid.tools ? w.value(aid.tools.bonus, undefined, {}, actor) : 0
  const extra: Part[] = value === 0 ? [] : [{ value, type: 'circumstance', label: tool!.name ?? w.content.item(tool!.base).name, source: tool!.base }]
  const { total, parts } = stack([...w.stat(actor, aid.skill, { tags: ['aid'], target }).parts, ...extra])
  return { roll: { goal: w.value(aid.dc, undefined, {}, actor), bonus: total, one: false, twenty: false }, parts, extra, tool }
}
/** Tries it, with the action paid. */
export function giveAid(w: World, actor: string, action: Action, target: string): void {
  const aid = action.aid!
  const { roll: { goal }, extra, tool } = previewAid(w, actor, aid, target)
  const { success } = w.skillCheck(actor, aid.skill, goal, { target, tags: ['aid'], extra })
  if (tool && aid.tools?.spent) spendCharge(w, actor, tool.id)
  if (!success) return
  for (const feature of worsening(w, aid.ends, target)) w.removeFeature(target, feature, 'treated')
  const creature = w.creature(target)
  const bled = !creature.stable
  creature.stable = true
  if (aid.spares) creature.tended = true
  w.touch()
  w.log({ type: 'note', who: target, feature: action.id, text: bled ? 'works, the bleeding stops' : 'works, the wound is dressed', data: {} })
}
