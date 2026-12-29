// Conversations as one reads a play: who says what, what one can answer, and where it leads. For authors who do not want to read YAML.
import { DialogueSchema, doersOf, nameOf, OWN, saidBy, type Condition, type Effect, type Line, type RawDefinition } from '@fukuro/story'
import { parseDefinitions } from '@fukuro/story/yaml'
import { isMap, isScalar, isSeq, parseAllDocuments, Scalar, type Node } from 'yaml'

export interface Said { /** Its permanent ID, to change it by. */ id: string; who: string; text: string; when?: string; /** Who does what while it is said, in words. */ gestures?: string[] }
/** `to`: the name of a node, or "end". */
export interface Way { word?: string; to: string }
export interface Answer extends Omit<Said, 'who'> { check?: string; does: string[]; ways: Way[]; leaves: boolean; once: boolean }
export interface Beat { name: string; line: number; said: Said[]; does: string[]; answers: Answer[]; to?: string }
export interface Play { id: string; title: string; summary: string; begins: { to: string; when?: string }[]; beats: Beat[] }
type Names = (id: string) => string

/** How somebody or something is called: by its name, or in the words of its ID. */
export function namesIn(definitions: readonly RawDefinition[]): Names {
  const known = new Map(definitions.map(({ data }) => data as { id?: string; name?: string } | null).filter((it) => it?.id && it.name).map((it) => [it!.id!, it!.name!]))
  return (id) => known.get(id) ?? ({ speaker: 'whoever talks', main: 'the hero', owner: 'the owner' } as Record<string, string>)[id] ?? nameOf(id).replace(/^\w+\./, '').replaceAll('-', ' ')
}
const list = (value: unknown): string => (Array.isArray(value) ? value.join(' or ') : String(value))

/** A condition in a few words. */
export function wordsOf(c: Condition, name: Names): string {
  const it = c as Record<string, any>
  const many = (parts: Condition[], glue: string) => parts.map((p) => wordsOf(p, name)).join(glue)
  const amount = 'is' in it ? (it['is'] === true ? '' : it['is'] === false ? ' is not so' : ` is ${list(it['is'])}`) : 'at-least' in it ? ` is at least ${it['at-least']}` : 'at-most' in it ? ` is at most ${it['at-most']}` : 'includes' in it ? ` includes ${name(it['includes'])}` : ''
  if ('all' in it) return many(it['all'], ', and ')
  if ('any' in it) return many(it['any'], ', or ')
  if ('none' in it) return `not: ${many(it['none'], ', nor ')}`
  if ('count' in it) return `at least ${it['at-least']} of: ${many(it['count'], '; ')}`
  if ('state' in it) return `${name(it['state'])}${it['of'] ? ` of ${name(it['of'])}` : ''}${amount}`
  if ('fact' in it) return `${it['fact']} of ${name(it['of'])}${amount}`
  if ('held' in it) return `they have ${it['at-least'] ? `${it['at-least']} × ` : ''}${[it['held']].flat().map(name).join(' or ')}`
  if ('obtained' in it) return `they once had ${it['at-least'] ? `${it['at-least']} × ` : ''}${[it['obtained']].flat().map(name).join(' or ')}`
  if ('option' in it) return `"${name(it['option'])}" was ${it['was'] === 'never-offered' ? 'never offered' : it['was']}`
  if ('quest' in it) return `the quest "${name(it['quest'])}"${it['outcome'] ? ` ended with "${name(it['outcome'])}"` : ` is ${list(it['is'] ?? 'active')}`}`
  if ('objective' in it) return `"${name(it['objective'])}" is ${it['is']}`
  if ('fate' in it) return `${name(it['fate'])} is ${list(it['is'])}`
  if ('hostile' in it) return `${name(it['hostile'])} is hostile`
  if ('in-party' in it) return `${name(it['in-party'])} travels along`
  if ('here' in it) return `${name(it['here'])} is here`
  if ('since' in it) return `some time has passed since ${typeof it['since'] === 'string' ? name(it['since']) : it['since'].happened} (${Object.entries(it['at-least']).map(([unit, n]) => `${n} ${unit}`).join(', ')})`
  const of = Object.values((it['with'] ?? {}) as Record<string, unknown>).map((v) => (typeof v === 'string' ? name(v) : JSON.stringify(v)))
  return `it has happened before: ${it['happened']}${of.length > 0 ? ` (${of.join(', ')})` : ''}`
}
/** What an effect does, in a few words. */
export function deedOf(effect: Effect, name: Names): string {
  const it = effect as Record<string, any>
  const count = it['count'] > 1 ? `${it['count']} × ` : ''
  const of = (it['of'] ? ` of ${name(it['of'])}` : '') + (it['toward'] ? ` toward ${name(it['toward'])}` : '')
  if ('deed' in it) return `counts as ${it['deed'].replaceAll('-', ' ')}`
  if ('set' in it) return `${name(it['set'])}${of}: ${it['to'] === true ? 'yes' : it['to'] === false ? 'no' : list(it['to'])}`
  if ('change' in it) return `${name(it['change'])}${of} ${it['by'] < 0 ? '−' : '+'}${Math.abs(it['by'])}`
  if ('add' in it) return `${name(it['add'])}${of}: now also ${name(it['value'])}`
  if ('remove' in it) return `${name(it['remove'])}${of}: no longer ${name(it['value'])}`
  if ('give' in it) return `they get ${count}${name(it['give'])}`
  if ('take' in it) return `they lose ${count}${name(it['take'])}`
  if ('fate' in it) return `${name(it['fate'])} is ${it['becomes']} now`
  if ('hostile' in it) return `${name(it['hostile'])} turns against them`
  if ('say' in it) return `a remark in passing: ${name(it['say'])}`
  if ('calm' in it) return `${name(it['calm'])} makes peace`
  if ('quest' in it) return `the quest "${name(it['quest'])}": ${it['do']}${it['outcome'] ? `, "${name(it['outcome'])}"` : ''}`
  if ('objective' in it) return `"${name(it['objective'])}" is done`
  const more = Object.entries((it['with'] ?? {}) as Record<string, unknown>).map(([key, v]) => (typeof v === 'string' ? name(v) : `${key.replaceAll('-', ' ')} ${JSON.stringify(v)}`)).join(', ')
  return `${'start' in it ? 'begins: ' : ''}${name(String(it['start'] ?? it['do']))}${more ? ` (${more})` : ''}`
}

/** The conversations in a file. What cannot be read is left out; the problems of the file say why. */
export function playsIn(text: string, name: Names): Play[] {
  return parseDefinitions(text).flatMap((raw): Play[] => {
    const read = DialogueSchema.safeParse(raw.data)
    if (!read.success) return []
    const d = read.data
    const when = (c: Condition | undefined) => (c ? { when: wordsOf(c, name) } : {})
    const voice = (...own: (string | undefined)[]) => { const id = saidBy(...own, d.voice); return id ? name(id) : 'Narrator' }
    const meanwhile = ({ gesture, mood }: Pick<Line, 'gesture' | 'mood'>, ...own: (string | undefined)[]) => {
      const by = saidBy(...own, d.voice)
      const does = [...Object.entries(doersOf(gesture, by)).map(([who, movement]) => `${name(who)}: ${movement.replaceAll('-', ' ')}`), ...Object.entries(doersOf(mood, by)).map(([who, face]) => `${name(who)}: ${face === OWN ? 'their own face' : `${face} face`}`)]
      return does.length > 0 ? { gestures: does } : {}
    }
    return [{
      id: d.id, title: name(d.id), summary: d.summary, begins: d.start.map((s) => ({ to: nameOf(s.to), ...when(s.when) })),
      beats: d.nodes.map((node, i): Beat => ({
        name: nameOf(node.id), line: raw.line?.(['nodes', i]) ?? 1,
        said: [...(node.text === undefined ? [] : [{ id: node.id, who: voice(node.voice), text: node.text, ...meanwhile(node, node.voice) }]), ...node.lines.map((l) => ({ id: l.id, who: voice(l.voice, node.voice), text: l.text, ...meanwhile(l, l.voice, node.voice), ...when(l.when) }))],
        does: node.effects.map((e) => deedOf(e, name)),
        answers: node.options.map((o): Answer => ({
          id: o.id, text: o.text, ...when(o.when), does: [...o.effects, ...(o.deeds ?? []).map((deed) => ({ deed }))].map((e) => deedOf(e as Effect, name)), leaves: o.leave, once: o.once === 'ever' || (o.check !== undefined && o.once === undefined),
          ...(o.check ? { check: `${o.check.skill}, DC ${o.check.dc}` } : {}),
          ways: [...(o.check ? [{ word: 'success', to: nameOf(o.check.success) }, { word: 'failure', to: nameOf(o.check.failure) }, ...(['critical-success', 'critical-failure'] as const).flatMap((way) => { const to = o.check![way]; return to === undefined ? [] : [{ word: way.replace('-', ' '), to: nameOf(to) }] })] : []), ...(o.to === undefined ? [] : [{ to: nameOf(o.to) }]), ...Object.entries(o.then ?? {}).map(([word, to]) => ({ word: word.replaceAll('-', ' '), to: nameOf(to) }))],
        })),
        ...(node.to === undefined ? {} : { to: nameOf(node.to) }),
      })),
    }]
  })
}

const PLAIN = /^[A-Za-z(][^:#\n"\\{}[\],&*!|>%@`]* [^:#\n"\\{}[\],&*!|>%@`]*[^\s:#\n"\\{}[\],&*!|>%@`]$/
/** Changes what is said at one place and leaves everything else in the file as it is, comments and all. Null: there is no such place, or it is not the only one. */
export function reword(text: string, id: string, to: string): string | null {
  const documents = parseAllDocuments(text)
  if ('empty' in documents) return null
  const found: Scalar[] = []
  const visit = (node: Node | null | undefined): void => {
    if (isSeq(node)) return node.items.forEach((it) => visit(it as Node))
    if (!isMap(node)) return
    const [own, said] = [node.get('id', true), node.get('text', true)]
    if (isScalar(own) && own.value === id && isScalar(said)) found.push(said)
    for (const { value } of node.items) visit(value as Node | null)
  }
  for (const document of documents) if (document.errors.length === 0) visit(document.contents)
  const [said] = found
  if (found.length !== 1 || !said?.range) return null
  const [start, end] = said.range
  const block = said.type === Scalar.BLOCK_FOLDED || said.type === Scalar.BLOCK_LITERAL
  const words = to.trim()
  return text.slice(0, start) + (PLAIN.test(words) ? words : JSON.stringify(words)) + (block && text.slice(start, end).endsWith('\n') ? '\n' : '') + text.slice(end)
}
