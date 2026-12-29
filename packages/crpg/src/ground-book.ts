// The book of grounds as data: what every kind the party has met does, and what becomes of it. Everything comes from the definitions; nobody writes an entry.
// Which ones the party has met: `groundsMet` in the state. docs/cookbook/add-a-ground.md
import { plainOf, turnsInto, type Content, type GameState, type Ground } from '@fukuro/rules'

export interface GroundChange {
  /** What touches it: "Fire". */
  by: string
  /** What happens then, as a sentence. */
  words: string
  /** What it becomes, if the party has met that too. */
  to: string | null
}
export interface GroundPage {
  id: string; name: string; text: string; glyph: string | null; look: Readonly<Record<string, unknown>>
  facts: { name: string; words: string }[]
  changes: GroundChange[]
  /** Which of the others it comes from. */
  from: { id: string; name: string; by: string }[]
}
const upper = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).replaceAll('-', ' ')
const wordOf = (content: Content, type: string): string => content.damageType(`damage-type.${type}`)?.name ?? upper(type)
const rounds = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`

function factsOf(content: Content, it: Ground): GroundPage['facts'] {
  const facts: GroundPage['facts'] = []
  const add = (name: string, words: string) => facts.push({ name, words })
  if (it.gives) { const { name, text } = content.feature(it.gives); add('Whoever is in it', text ? `${name}. ${text}` : name) }
  if (it.free) add('Walking', 'Steps on it cost nothing')
  else if (it.difficult) add('Walking', 'Every step counts twice')
  add('Lasts', it.lasts === undefined ? 'Until something changes it' : `${rounds(it.lasts)}${it.then ? `, then it is ${content.ground(turnsInto(content, it, it.then)).name}` : ''}`)
  if (it.spreads && it.touches) add('Spreads', 'Once a round, to whatever beside it catches')
  add('Flying', it.in === 'air' ? 'Does not help: it hangs in the air' : 'Whoever flies feels nothing of it')
  return facts
}
function changesOf(content: Content, it: Ground, met: ReadonlySet<string>): GroundChange[] {
  return Object.entries(it.touched).map(([type, { becomes, runs, hurts }]) => {
    const to = becomes === undefined || becomes === 'nothing' ? null : turnsInto(content, it, becomes)
    const said = [
      ...(becomes === undefined ? [] : [`${to === null ? 'It is gone' : `Turns into ${content.ground(to).name}`}${runs ? ', all of it that hangs together' : ''}`]),
      ...(hurts === undefined ? [] : [`${hurts === 'half' ? 'Half of the damage' : `${hurts} damage`} to whoever is on it${runs && becomes === undefined ? ', as far as it hangs together' : ''}`]),
    ]
    return { by: wordOf(content, type), words: said.join('. '), to: to !== null && met.has(to) ? to : null }
  }).filter((change) => change.words !== '')
}
/** Every kind of ground the party has met. Its versions stand behind the plain one. */
export function groundBook({ groundsMet }: Pick<GameState, 'groundsMet'>, content: Content): GroundPage[] {
  // A save may know some that the game does not have any more.
  const met = new Set(groundsMet.filter((id) => content.has(id)))
  const kinds = [...met].map((id) => content.ground(id))
  const place = (it: Ground) => [content.ground(plainOf(it)).name, it.variant ?? '', it.name] as const
  const sorted = kinds.sort((a, b) => { const [x, y] = [place(a), place(b)]; const i = x.findIndex((w, n) => w !== y[n]); return i < 0 ? 0 : x[i]! < y[i]! ? -1 : 1 })
  return sorted.map((it) => ({
    id: it.id, name: it.name, text: it.text ?? '', glyph: it.glyph ?? null, look: it.look ?? {},
    facts: factsOf(content, it), changes: changesOf(content, it, met),
    from: sorted.flatMap((other) => Object.entries(other.touched).flatMap(([type, { becomes }]) => (becomes !== undefined && becomes !== 'nothing' && turnsInto(content, other, becomes) === it.id ? [{ id: other.id, name: other.name, by: wordOf(content, type) }] : []))),
  }))
}
