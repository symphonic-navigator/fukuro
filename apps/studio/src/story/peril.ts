// What the label says before somebody walks through something bad. Whoever it does nothing to is not named.
import type { Peril } from '@fukuro/crpg'
import type { Content, GroundPreview, Harm } from '@fukuro/rules'

const listed = (all: readonly string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`)
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** Two at once hurt twice. */
const both = (a: Harm | undefined, b: Harm): Harm => (a ? { damage: a.damage + b.damage, types: [...new Set([...a.types, ...b.types])], chance: 1 - (1 - a.chance) * (1 - b.chance), also: [...new Set([...a.also, ...b.also])] } : b)
/** The names of what lies there, and a line for everybody who has something to fear from it. */
export function perilWords(perils: readonly Peril[], nameOf: (id: string) => string): { title: string; lines: string[] } {
  const names = [...new Set(perils.map((p) => p.name))]
  // Several patches of the same are one, as bad as the worst of them.
  const of = new Map<string, Harm>()
  for (const name of names) {
    const worst = new Map<string, Harm>()
    for (const { harms } of perils.filter((p) => p.name === name)) for (const [id, harm] of Object.entries(harms)) if ((worst.get(id)?.damage ?? -1) < harm.damage) worst.set(id, harm)
    for (const [id, harm] of worst) of.set(id, both(of.get(id), harm))
  }
  const who = new Map<string, string[]>()
  const say = (line: string, id: string) => who.set(line, [...(who.get(line) ?? []), nameOf(id)])
  for (const [id, { damage, types, chance, also }] of of) {
    if (damage > 0) say(`About ${Math.max(1, Math.round(damage))} ${types.length > 0 ? `${listed(types)} ` : ''}damage to`, id)
    if (also.length > 0) say(`${chance >= 1 ? '' : `${Math.max(5, Math.round(chance * 100))}% chance of `}${listed(also)} for`, id)
  }
  return { title: capital(listed(names)), lines: [...who].map(([line, ids]) => capital(`${line} ${listed(ids)}`)) }
}

/** What an ability makes of the ground: what becomes of what, and to whom that does something, own people first. `warning`: what one of them would suffer. */
export function groundLines({ changes, who }: GroundPreview, content: Pick<Content, 'ground' | 'leaning'>, nameOf: (id: string) => string, isOwn: (id: string) => boolean): { lines: string[]; warning: string } {
  const name = (id: string) => content.ground(id).name
  const lines = [...new Set(changes.map(({ from, to }) => (from === null ? `Leaves ${name(to!)}` : to === null ? `${name(from)}: gone` : `${name(from)} becomes ${name(to)}`)))]
  const ids = Object.keys(who).sort((a, b) => Number(isOwn(b)) - Number(isOwn(a)))
  const harms = (some: string[]) => {
    const zone = { zone: '', name: '', squares: [] }
    return perilWords([{ ...zone, harms: Object.fromEntries(some.flatMap((id) => { const { now, harm } = who[id]!; const bad = now ? { ...now, chance: 1, also: harm?.also ?? [] } : harm; return bad ? [[id, bad] as const] : [] })) }], nameOf).lines
  }
  lines.push(...harms(ids.filter((id) => !isOwn(id))))
  for (const id of ids) {
    const { heals, leans } = who[id]!
    if (heals > 0) lines.push(`Heals ${nameOf(id)} by about ${Math.max(1, Math.round(heals))}`)
    for (const [axis, by] of Object.entries(leans)) { const { low, high } = content.leaning(axis); lines.push(`Moves ${nameOf(id)} towards ${(by < 0 ? low : high).name} by ${Math.max(1, Math.round(Math.abs(by)))}`) }
  }
  const own = harms(ids.filter(isOwn))
  return { lines, warning: own.length > 0 ? `${own.join('. ')}!` : '' }
}
