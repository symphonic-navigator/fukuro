import type { StoryContent } from './content.ts'
import { saidBy, type NodeDef, type OptionDef } from './schema.ts'

/** Every text a player can read, by its permanent ID: for translation and voices. */
export function textsOf(content: StoryContent): { id: string; text: string; voice?: string }[] {
  const out: { id: string; text: string; voice?: string }[] = []
  const add = (id: string, text: string | undefined, voice?: string) => void (text && out.push({ id, text, ...(voice === undefined ? {} : { voice }) }))
  const option = (o: OptionDef) => { add(o.id, o.text); if (o.label) add(`${o.id}.label`, o.label) }
  const node = (n: NodeDef, voice?: string) => {
    add(n.id, n.text, saidBy(n.voice, voice))
    for (const l of n.lines) add(l.id, l.text, saidBy(l.voice, n.voice, voice))
    n.options.forEach(option)
  }
  for (const kind of ['character', 'group', 'item', 'place', 'state'] as const) for (const def of content.all(kind)) { add(`${def.id}.name`, def.name); if ('hint' in def && def.secret) add(`${def.id}.hint`, def.hint) }
  for (const it of [content.settings, ...content.all('character')]) for (const l of it['steps-in']) add(l.id, l.text)
  for (const d of content.all('dialogue')) for (const n of d.nodes) node(n, d.voice)
  for (const c of content.all('contribution')) {
    ;[...c.add, ...c.replace.map((r) => r.by)].forEach(option)
    for (const l of c.lines) add(l.id, l.text, saidBy(l.voice))
    for (const n of c.nodes) node(n)
    for (const { option: id, because } of c.lock) add(`${c.id}.lock.${id}`, because)
    for (const { option: id, text } of c.reword) add(`${c.id}.reword.${id}`, text)
    add(`${c.id}.forbid`, c.preflight?.forbid)
    if (c.preflight?.ask) for (const it of ['text', 'yes', 'no'] as const) add(`${c.id}.ask.${it}`, c.preflight.ask[it])
  }
  for (const b of content.all('bark')) for (const l of b.lines) { const who = l.voice ?? b.voice; add(l.id, l.text, who) }
  for (const q of content.all('quest')) {
    add(`${q.id}.name`, q.name)
    q.names.forEach((it, i) => add(`${q.id}.names.${i}`, it.name))
    for (const n of q.needs) add(`${q.id}.needs.${n.character}`, n.because)
    for (const s of q.stages) { add(s.id, s.journal); for (const o of s.objectives) add(o.id, o.text) }
    for (const o of q.outcomes) add(`${q.id}.${o.id}`, o.text)
    for (const l of q['lock-outs']) { add(l.id, l.because); if (l.warning) add(`${l.id}.warning`, l.warning) }
    for (const o of q.outcomes) if (o.warning) add(`${o.id}.warning`, o.warning)
  }
  return out
}

/** Something that can be heard. `voice` as the story says it: a character, `main`, `speaker`, or nothing for the narrator. `in`: the definition it stands in. */
export interface Spoken { id: string; text: string; voice?: string; kind: 'line' | 'remark'; in: string }
/** Everything that is said aloud: what people say, and what the narrator tells. Without a `voice` it is the narrator. */
export function linesOf(content: StoryContent): Spoken[] {
  const where = new Map<string, Pick<Spoken, 'kind' | 'in'>>()
  for (const def of [...content.all('dialogue'), ...content.all('contribution')]) {
    for (const n of def.nodes) for (const { id } of [n, ...n.lines]) where.set(id, { kind: 'line', in: def.id })
    if ('lines' in def) for (const { id } of def.lines) where.set(id, { kind: 'line', in: def.id })
  }
  for (const it of [content.settings, ...content.all('character')]) for (const { id } of it['steps-in']) where.set(id, { kind: 'line', in: it.id })
  for (const b of content.all('bark')) for (const { id } of b.lines) where.set(id, { kind: 'remark', in: b.id })
  return textsOf(content).flatMap((text) => { const it = where.get(text.id); return it ? [{ ...text, ...it }] : [] })
}
/** Whether an option is something the hero does, not something they say. `thing`: the conversation is about a thing, not with a person. */
export const isDeed = ({ aloud }: Pick<OptionDef, 'aloud'>, thing: boolean): boolean => !(aloud ?? !thing)
/** The answers of the player that are words and no deeds. In a conversation with a person that is every option that does not say otherwise, at a thing none. */
export function answersOf(content: StoryContent): Omit<Spoken, 'voice' | 'kind'>[] {
  const out: Omit<Spoken, 'voice' | 'kind'>[] = []
  const dialogues = content.all('dialogue')
  const add = (at: string, deeds: boolean, options: readonly OptionDef[]) => { for (const option of options) if (!isDeed(option, deeds)) out.push({ id: option.id, text: option.text, in: at }) }
  for (const d of dialogues) for (const n of d.nodes) add(d.id, d.thing, n.options)
  for (const c of content.all('contribution')) {
    const { to } = c
    const at = to === undefined ? [] : dialogues.filter((d) => ('node' in to ? d.nodes.some((n) => n.id === to.node) : d.tags.includes(to.tag) || d.nodes.some((n) => n.tags.includes(to.tag))))
    const deeds = at.length > 0 && at.every((d) => d.thing)
    add(c.id, deeds, [...c.add, ...c.replace.map((r) => r.by), ...c.nodes.flatMap((n) => n.options)])
  }
  return out
}
