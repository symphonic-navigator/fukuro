// The combat log in words. Every line can carry the numbers behind it.
import type { Content, CountedPart, GameEvent, GameState } from '@fukuro/rules'

export interface LogLine {
  seq: number
  tone: 'turn' | 'good' | 'bad' | 'plain' | 'quiet'
  text: string
  /** Shown when the line is unfolded: a heading with the parts of the number. */
  details: { title: string; parts: CountedPart[]; note?: string }[]
}
const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)
const REASONS: Record<string, string> = { attack: 'attack', confirm: 'to confirm', stabilize: 'to stabilize' }
export const SAVE_NAMES: Record<string, string> = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }

export function describe(event: GameEvent, state: GameState, content: Content): LogLine | null {
  const name = (id: string): string => state.creatures[id]?.name ?? id
  const what = (id: string): string => (content.has(id) ? content.all().find((d) => d.id === id)!.name : id)
  const itemName = (id: string): string => state.items[id] ? (state.items[id].name ?? content.item(state.items[id].base).name) : 'an item'
  const line = (tone: LogLine['tone'], text: string, details: LogLine['details'] = []): LogLine => ({ seq: event.seq, tone, text, details })

  switch (event.type) {
    case 'round': return line('turn', event.surprise ? 'Surprise round' : `Round ${event.round}`)
    case 'turn': return line('quiet', `${name(event.who)} acts.`)
    case 'attack': {
      const verb = { hit: 'hits', critical: 'scores a critical hit against', miss: 'misses', concealed: 'strikes past', negated: 'would hit, but not' }[event.outcome]
      const how = event.opportunity ? 'takes the opening and ' : ''
      const details: LogLine['details'] = [
        { title: `Attack ${signed(event.bonus)}`, parts: event.parts, note: `Rolled ${event.natural}, total ${event.total}.` },
        { title: `${event.touch ? 'Touch AC' : 'AC'} ${event.ac}`, parts: event.acParts },
      ]
      if (event.confirm) details[0]!.note += ` Confirmation: rolled ${event.confirm.natural}, total ${event.confirm.total}.`
      const confirm = event.confirm ? `, ${event.outcome === 'critical' ? 'confirmed' : 'not confirmed'} with ${event.confirm.total}` : ''
      return line(event.outcome === 'miss' || event.outcome === 'concealed' ? 'plain' : 'bad',
        `${name(event.attacker)} ${how}${verb} ${name(event.target)} (${event.label}: ${event.natural} ${signed(event.bonus)} = ${event.total} vs ${event.touch ? 'touch ' : ''}AC ${event.ac}${confirm})`, details)
    }
    case 'damage': {
      if (event.parts.length === 0) return null
      const rows: CountedPart[] = event.parts.map((p, i) => ({ value: p.taken, type: 'untyped', label: `${p.label}, ${p.type}: ${p.rolled}${p.note ? ` (${p.note})` : ''}`, source: String(i), counts: true }))
      const why = event.amount === 0 ? event.parts.map((p) => p.note).filter(Boolean)[0] : undefined
      return line('bad', event.amount === 0 ? `${name(event.target)} takes no damage${why ? ` (${why})` : ''}.` : `${name(event.target)} takes ${event.amount} damage${event.taken < event.amount ? `, ${event.amount - event.taken} of it from temporary hit points` : ''}. ${event.hp} HP left.`, [{ title: `Damage ${event.amount}`, parts: rows }])
    }
    case 'heal': return event.amount === 0 ? null : line('good', `${name(event.target)} regains ${event.amount} hit points. ${event.hp} HP now.`)
    case 'save': return line(event.success ? 'good' : 'bad', `${name(event.saver)} ${event.success ? 'makes' : 'fails'} the ${SAVE_NAMES[event.save] ?? event.save} save against ${event.against} (${event.natural ? `${event.natural} ${signed(event.bonus)} = ${event.total}` : 'automatic'} vs DC ${event.dc}).`,
      [{ title: `${SAVE_NAMES[event.save] ?? event.save} ${signed(event.bonus)}`, parts: event.parts }])
    case 'check': return line('plain', `${name(event.actor)}: ${event.check}${event.target ? ` against ${name(event.target)}` : ''} ${event.success ? 'succeeds' : 'fails'} (${event.natural} ${signed(event.bonus)} = ${event.total} vs ${event.dc}).`, event.parts.length > 0 ? [{ title: `${event.check} ${signed(event.bonus)}`, parts: event.parts }] : [])
    case 'roll': return event.purpose in REASONS ? null : line('quiet', `${name(event.roller)} rolls ${event.results.length}${event.die} for ${event.purpose}: ${event.results.join(', ')}${event.bonus ? ` ${signed(event.bonus)}` : ''}${event.note ? ` (${event.note})` : ''}`)
    case 'cast': return line('plain', `${name(event.caster)} casts ${what(event.spell)}${event.targets.length > 0 && !(event.targets.length === 1 && event.targets[0] === event.caster) ? ` on ${event.targets.map(name).join(', ')}` : ''}.`)
    case 'used': return line('plain', `${name(event.actor)} uses ${what(event.action)}${event.targets.length > 0 && event.targets[0] !== event.actor ? ` on ${event.targets.map(name).join(', ')}` : ''}.`)
    case 'applied': return line('plain', `${name(event.target)}: ${what(event.feature)}.`)
    case 'removed': return line('quiet', `${what(event.feature)} ends for ${name(event.target)} (${event.reason}).`)
    case 'immune': return line('plain', `${name(event.target)} is immune to ${event.to}.`)
    case 'resisted': return line('plain', `${name(event.target)} resists ${what(event.spell)} (${event.total} vs ${event.resistance}).`)
    case 'ability-damage': return line('bad', `${name(event.target)} loses ${event.amount} ${event.ability.toUpperCase()}.`)
    case 'dropped': return line('bad', `${name(event.who)} goes down.`)
    case 'died': return line('bad', `${name(event.who)} ${state.creatures[event.who]?.scores.con === null ? 'is destroyed' : 'dies'}.`)
    case 'moved': {
      const feet = distance([event])
      return line('quiet', `${name(event.who)} ${{ pushed: 'makes room', placed: 'is somewhere else', step: 'takes a 5-foot step', move: `moves ${feet} feet`, charge: `charges ${feet} feet`, withdraw: `withdraws ${feet} feet` }[event.kind]}.`)
    }
    case 'zone': return line('quiet', event.gone ? `${event.name} is gone.` : `${event.name} covers ${event.squares.length} squares.`)
    case 'item': return event.creature === null ? null : line('quiet', `${name(event.creature)}: ${itemName(event.item)} ${event.change.replace('-', ' ')}.`)
    case 'joined': return event.who === event.by ? null : line('plain', `${name(event.who)} appears.`)
    case 'left': return line('quiet', `${name(event.who)} is gone.`)
    case 'initiative': return line('quiet', `Initiative: ${event.order.map((e) => `${name(e.creature)} ${e.initiative}`).join(', ')}.`)
    case 'combat-ended': return line('turn', `The fight is over. ${event.winner === 'nobody' ? 'Nobody is left standing.' : `The ${event.winner} win.`}`)
    case 'rested': return line('good', `${event.who.map(name).join(', ')} slept for eight hours.`)
    case 'note': return line('quiet', `${name(event.who)}: ${what(event.feature)} ${event.text}.`)
    case 'spent': return null
  }
}

type Moved = Extract<GameEvent, { type: 'moved' }>
/** Every second diagonal step counts double. */
function distance(steps: Moved[]): number {
  let diagonals = 0
  return steps.reduce((feet, { from, to }) => feet + (from.x !== to.x && from.y !== to.y && ++diagonals % 2 === 0 ? 10 : 5), 0)
}
/** A whole list of events in words. Moving square by square becomes one line. */
export function describeAll(events: GameEvent[], state: GameState, content: Content): LogLine[] {
  const lines: LogLine[] = []
  for (let i = 0; i < events.length; i++) {
    const event = events[i]!
    const line = describe(event, state, content)
    if (!line) continue
    if (event.type === 'moved' && ['move', 'charge', 'withdraw'].includes(event.kind)) {
      const steps = [event]
      for (let next = events[i + 1]; next?.type === 'moved' && next.who === event.who && next.kind === event.kind; next = events[i + 1]) {
        steps.push(next)
        i++
      }
      line.text = line.text.replace(/\d+ feet/, `${distance(steps)} feet`)
    }
    lines.push(line)
  }
  return lines
}
