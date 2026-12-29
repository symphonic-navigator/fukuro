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

/** Everything that is said aloud: what people say, and what the narrator tells. Without a `voice` it is the narrator. */
export function linesOf(content: StoryContent): { id: string; text: string; voice?: string }[] {
  const nodes = [...content.all('dialogue'), ...content.all('contribution')].flatMap((def) => [...def.nodes.flatMap((n) => [n.id, ...n.lines.map((l) => l.id)]), ...('lines' in def ? def.lines.map((l) => l.id) : [])])
  const spoken = new Set([...nodes, ...content.all('bark').flatMap((b) => b.lines.map((l) => l.id))])
  return textsOf(content).filter((text) => spoken.has(text.id))
}
