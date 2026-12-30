// What somebody says in passing: a line over a head, without a conversation.
import { evaluate, isHere, type Asker } from './conditions.ts'
import type { Draft } from './draft.ts'
import { filler } from './fill.ts'
import { sameId } from './names.ts'
import { doersOf } from './schema.ts'

/** Picks what fits, and writes it into the log as "barked". The game shows it from there. If nothing fits, nobody says anything. */
export function sayBark<W>(draft: Draft<W>, id: string, asker: Asker): void {
  const { content, host } = draft
  const bark = content.find('bark', id)
  if (!bark) return draft.problem('unknown-bark', `There is no ${id}.`, id)
  const { main } = host.party(draft.world)
  const speaker = asker.speaker ?? draft.by ?? main
  const reader = draft.reader({ ...asker, speaker })
  const fitting = bark.lines.map((line) => { const voice = line.voice ?? bark.voice; return { ...line, who: voice === 'speaker' ? speaker : voice === 'main' ? main : voice } })
    .filter((line) => isHere(reader, line.who) && (!line.when || evaluate(line.when, reader).met))
  if (fitting.length === 0) return
  const told = filler(host, content, draft.world, speaker)
  for (const line of bark.pick === 'all' ? fitting : [bark.pick === 'first' ? fitting[0]! : next()]) {
    const gestures = Object.fromEntries(Object.entries(doersOf(line.gesture, line.who)).map(([who, movement]) => [who === 'speaker' ? speaker : who, movement]))
    draft.log('barked', { bark: id, line: line.id, who: line.who, text: told(line.text), ...(line.pause ? { pause: line.pause } : {}), ...(Object.keys(gestures).length > 0 ? { gestures } : {}) })
  }
  /** The one after the last one that was said, in the order of the file. */
  function next() {
    const last = reader.index.with('barked', 'bark', id).at(-1)
    const at = last ? bark!.lines.findIndex((line) => sameId(line.id, String(last['line']))) : -1
    return fitting.find((line) => bark!.lines.findIndex((it) => it.id === line.id) > at) ?? fitting[0]!
  }
}
