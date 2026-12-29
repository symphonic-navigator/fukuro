// The combat log in words. Every line can carry the numbers behind it.
import { leaningShown, ALL_KNOWN, checkKind, type Content, type CountedPart, type GameEvent, type GameState } from '@fukuro/rules'

export interface LogLine {
  seq: number
  tone: 'turn' | 'good' | 'bad' | 'plain' | 'quiet'
  text: string
  /** The same without the numbers, for whoever shows them beside it. */
  short?: string
  /** The die behind it, and what it had to reach. */
  roll?: LogRoll
  /** What the moment itself gave or took, such as "flanking +2". */
  because?: string[]
  /** The first line of a round, or something the player was told on the screen. */
  kind?: 'round' | 'message'
  /** Shown when the line is unfolded: a heading with the parts of the number. `die` lies before them, `total` is what they come to. */
  details: { title: string; parts: CountedPart[]; note?: string; die?: number; total?: number }[]
}
export interface LogRoll { natural: number; total: number; goal: number; /** "AC", "touch AC" or "DC". */ against: string; good: boolean }
/** Flanking, cover, higher ground: everything that comes from where and how they stand. */
const ofTheMoment = (parts: readonly CountedPart[], on = ''): string[] => parts.filter((p) => p.counts && p.source.startsWith('situation/')).map((p) => `${p.label}${on} ${signed(p.value)}`)
/** What each step of knowing a creature adds, see LORE_STEPS. */
export const LORE_WORDS = ['its defences', 'strengths and weaknesses', 'its attacks', 'all its abilities'] as const
const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
/** "faction.old-guard" → "the old guard". */
export const sideName = (side: string): string => `the ${side.slice(side.indexOf('.') + 1).replaceAll('-', ' ')}`
const REASONS: Record<string, string> = { attack: 'attack', confirm: 'to confirm', stabilize: 'to stabilize' }
export const SAVE_NAMES: Record<string, string> = { fort: 'Fortitude', ref: 'Reflex', will: 'Will' }

export function describe(event: GameEvent, state: GameState, content: Content): LogLine | null {
  const name = (id: string): string => state.creatures[id]?.name ?? id
  const what = (id: string): string => (content.has(id) ? content.all().find((d) => d.id === id)!.name : checkKind(content, id)?.name ?? (id === 'caster-level' ? 'Caster level' : id))
  const itemName = (id: string): string => state.items[id] ? (state.items[id].name ?? content.item(state.items[id].base).name) : 'an item'
  /** What hurts a hero is bad news, what hurts a monster is good news. */
  const hurts = (id: string): LogLine['tone'] => (state.creatures[id]?.side === 'heroes' ? 'bad' : 'good')
  const helps = (id: string): LogLine['tone'] => (state.creatures[id]?.side === 'heroes' ? 'good' : 'bad')
  const line = (tone: LogLine['tone'], text: string, details: LogLine['details'] = [], more: Pick<LogLine, 'short' | 'roll' | 'because'> = {}): LogLine => ({ seq: event.seq, tone, text, details, ...more })
  /** A die against a number: what the line says of it without the numbers, and the numbers beside it. */
  const rolled = (it: { natural: number; total: number }, goal: number, against: string, good: boolean, short: string, because: string[] = []) => ({ short, roll: { natural: it.natural, total: it.total, goal, against, good }, ...(because.length > 0 ? { because } : {}) })

  switch (event.type) {
    case 'round': return { ...line('turn', event.surprise ? 'Surprise round' : `Round ${event.round}`), kind: 'round' }
    case 'turn': return line('quiet', `${name(event.who)} ${event.again ? 'goes on' : 'acts'}.`)
    case 'attack': {
      const verb = { hit: 'hits', critical: 'scores a critical hit against', miss: 'misses', concealed: 'strikes past', negated: 'would hit, but not' }[event.outcome]
      const how = event.opportunity ? 'takes the opening and ' : ''
      const details: LogLine['details'] = [
        { title: `Attack ${signed(event.bonus)}`, parts: event.parts, note: `Rolled ${event.natural}, total ${event.total}.`, die: event.natural, total: event.total },
        { title: `${event.touch ? 'Touch AC' : 'AC'} ${event.ac}`, parts: event.acParts, total: event.ac },
      ]
      if (event.confirm) {
        details[0]!.note += ` Confirmation: rolled ${event.confirm.natural}, total ${event.confirm.total}.`
        details.push({ title: event.outcome === 'critical' ? 'Confirmed: a critical hit' : 'Not confirmed: no critical hit', parts: [], die: event.confirm.natural, total: event.confirm.total })
      }
      const confirm = event.confirm ? `, ${event.outcome === 'critical' ? 'confirmed' : 'not confirmed'} with ${event.confirm.total}` : ''
      return line(event.outcome === 'miss' || event.outcome === 'concealed' ? 'plain' : hurts(event.target),
        `${name(event.attacker)} ${how}${verb} ${name(event.target)} (${event.label}: ${event.natural} ${signed(event.bonus)} = ${event.total} vs ${event.touch ? 'touch ' : ''}AC ${event.ac}${confirm})`, details,
        rolled(event, event.ac, event.touch ? 'touch AC' : 'AC', event.outcome === 'hit' || event.outcome === 'critical', `${name(event.attacker)} ${how}${verb} ${name(event.target)}: ${event.label}`, [...ofTheMoment(event.parts), ...ofTheMoment(event.acParts, ': AC')]))
    }
    case 'damage': {
      if (event.parts.length === 0) return null
      const rows = [...event.parts.flatMap(damageRows), ...(event.eased ? [{ value: event.eased.to - event.eased.from, type: 'untyped', label: 'difficulty', source: 'difficulty', counts: true } satisfies CountedPart] : [])]
      const why = event.amount === 0 ? event.parts.map((p) => p.note).filter(Boolean)[0] : undefined
      return line(event.amount === 0 ? 'plain' : hurts(event.target), event.amount === 0 ? `${name(event.target)} takes no damage${why ? ` (${why})` : ''}.` : `${name(event.target)} takes ${event.amount} damage${event.taken < event.amount ? `, ${event.amount - event.taken} of it from temporary hit points` : ''}. ${event.hp} HP left.`, [{ title: `Damage ${event.amount}`, parts: rows, total: event.amount, ...(event.eased ? { note: `${event.eased.from} by the rulebook, ${event.eased.to} by the difficulty.` } : {}) }])
    }
    case 'heal': return event.amount === 0 ? null : line(helps(event.target), `${name(event.target)} regains ${event.amount} hit points. ${event.hp} HP now.`)
    case 'save': return line(event.success ? helps(event.saver) : hurts(event.saver), `${name(event.saver)} ${event.success ? 'makes' : 'fails'} the ${SAVE_NAMES[event.save] ?? event.save} save against ${event.against} (${event.natural ? `${event.natural} ${signed(event.bonus)} = ${event.total}` : 'automatic'} vs DC ${event.dc}).`,
      [{ title: `${SAVE_NAMES[event.save] ?? event.save} ${signed(event.bonus)}`, parts: event.parts, ...(event.natural ? { die: event.natural, total: event.total } : {}) }],
      event.natural ? rolled(event, event.dc, 'DC', event.success, `${name(event.saver)} ${event.success ? 'makes' : 'fails'} the ${SAVE_NAMES[event.save] ?? event.save} save against ${event.against}`, ofTheMoment(event.parts)) : {})
    case 'check': return line('plain', `${name(event.actor)}: ${what(event.check)}${event.target ? ` ${state.creatures[event.target]?.side === state.creatures[event.actor]?.side ? 'for' : 'against'} ${name(event.target)}` : ''} ${event.success ? 'succeeds' : 'fails'} (${event.natural} ${signed(event.bonus)} = ${event.total} vs ${event.dc}).`, event.parts.length > 0 ? [{ title: `${what(event.check)} ${signed(event.bonus)}`, parts: event.parts, die: event.natural, total: event.total }] : [],
      rolled(event, event.dc, 'DC', event.success, `${name(event.actor)}: ${what(event.check)}${event.target ? ` ${state.creatures[event.target]?.side === state.creatures[event.actor]?.side ? 'for' : 'against'} ${name(event.target)}` : ''} ${event.success ? 'succeeds' : 'fails'}`, ofTheMoment(event.parts)))
    case 'found': {
      const { check } = event
      return line(helps(event.who), `${name(event.who)} finds something: ${event.name}${check ? ` (${what(check.skill)}: ${check.natural} ${signed(check.bonus)} = ${check.total} vs ${check.dc})` : ''}.`,
        check && check.parts.length > 0 ? [{ title: `${what(check.skill)} ${signed(check.bonus)}`, parts: check.parts, die: check.natural, total: check.total }] : [],
        check ? rolled(check, check.dc, 'DC', true, `${name(event.who)} finds something: ${event.name}`) : {})
    }
    case 'noticed-nothing': return state.creatures[event.who]?.side !== 'heroes' ? null
      : line('quiet', `${name(event.who)} looks around and notices nothing (${what(event.skill)}: ${event.natural} ${signed(event.bonus)} = ${event.total}).`, event.parts.length > 0 ? [{ title: `${what(event.skill)} ${signed(event.bonus)}`, parts: event.parts, die: event.natural, total: event.total }] : [])
    case 'lore': {
      const best = event.rolls.reduce<(typeof event.rolls)[number] | null>((a, b) => (a && a.level >= b.level ? a : b), null)
      const said = event.level >= ALL_KNOWN ? 'everything' : LORE_WORDS.slice(event.before, event.level).join(', ')
      const details = event.rolls.map((r) => ({ title: `${name(r.who)}: ${what(r.skill)} ${signed(r.bonus)}`, parts: r.parts, note: `Rolled ${r.natural}, total ${r.total} vs ${r.dc}.`, die: r.natural, total: r.total }))
      if (event.level <= event.before) return line('quiet', `${event.name}: nobody remembers anything ${event.before > 0 ? 'new' : 'about it'}.`, details)
      return line('good', `${best ? `${name(best.who)} knows ${event.name}` : `The party learns about ${event.name}`}: ${said}${best ? ` (${what(best.skill)}: ${best.natural} ${signed(best.bonus)} = ${best.total} vs ${best.dc})` : ''}.`, details)
    }
    case 'searched': return line('quiet', `${name(event.who)} searches the surroundings${event.found.length > 0 ? '' : ' and finds nothing'}.`)
    case 'roll': return event.purpose in REASONS ? null : line('quiet', `${name(event.roller)} rolls ${event.results.length}${event.die} for ${event.purpose}: ${event.results.join(', ')}${event.bonus ? ` ${signed(event.bonus)}` : ''}${event.note ? ` (${event.note})` : ''}`)
    case 'cast': return line('plain', `${name(event.caster)} casts ${what(event.spell)}${event.targets.length > 0 && !(event.targets.length === 1 && event.targets[0] === event.caster) ? ` on ${event.targets.map(name).join(', ')}` : ''}.`)
    case 'used': return line('plain', `${name(event.actor)} uses ${what(event.action)}${event.targets.length > 0 && event.targets[0] !== event.actor ? ` on ${event.targets.map(name).join(', ')}` : ''}.`)
    case 'applied': return line('plain', `${name(event.target)}: ${what(event.feature)}.`)
    case 'removed': return line('quiet', `${what(event.feature)} ends for ${name(event.target)} (${event.reason}).`)
    case 'immune': return line('plain', `${name(event.target)} is immune to ${event.to}.`)
    case 'resisted': return line('plain', `${name(event.target)} resists ${what(event.spell)} (${event.total} vs ${event.resistance}).`)
    case 'ability-damage': return line(hurts(event.target), `${name(event.target)} loses ${event.amount} ${event.ability.toUpperCase()}.`)
    case 'dropped': return line(hurts(event.who), `${name(event.who)} goes down.`)
    case 'died': return line(hurts(event.who), `${name(event.who)} ${state.creatures[event.who]?.scores.con === null ? 'is destroyed' : 'dies'}.`)
    case 'moved': {
      const feet = distance([event])
      return line('quiet', `${name(event.who)} ${{ pushed: 'makes room', placed: 'is somewhere else', step: 'takes a 5-foot step', move: `moves ${feet} feet`, charge: `charges ${feet} feet`, withdraw: `withdraws ${feet} feet`, jumps: 'jumps aside', falls: `falls into a pit, ${event.to.down?.feet ?? 0} feet deep`, climbs: event.to.down ? `climbs, ${event.to.down.feet} feet to go` : 'climbs out of the pit', slips: 'slips from the wall', lifted: 'is back on level ground' }[event.kind]}.`)
    }
    case 'operated': return line('plain', `${name(event.who)} uses the ${event.name.toLowerCase()}${event.from === event.to ? '' : ` (${event.to})`}.`)
    case 'smashed': return line('plain', `${name(event.who)} ${event.hit ? 'strikes' : 'misses'} the ${event.name.toLowerCase()} (${event.label}: ${event.natural} ${signed(event.bonus)} = ${event.total} vs AC ${event.ac})${event.hit ? event.amount > 0 ? `, ${event.amount} damage` : ', and does not scratch it' : ''}.`, [{ title: `Attack ${signed(event.bonus)}`, parts: event.parts, die: event.natural, total: event.total }],
      rolled(event, event.ac, 'AC', event.hit, `${name(event.who)} ${event.hit ? 'strikes' : 'misses'} the ${event.name.toLowerCase()}: ${event.label}${event.hit ? event.amount > 0 ? `, ${event.amount} damage` : ', and does not scratch it' : ''}`, ofTheMoment(event.parts)))
    case 'broken': return line('turn', `The ${event.name.toLowerCase()} breaks.`)
    case 'work': {
      const deed = event.action ? what(event.action) : state.encounter?.fixtures[event.thing ?? '']?.name ?? 'the work'
      if (event.change === 'done') return null
      if (event.change === 'lost') return line(helps(event.who) === 'bad' ? 'good' : 'bad', `${name(event.who)}: ${deed} is broken off.`)
      return line('turn', `${name(event.who)} ${event.change === 'begun' ? 'begins' : 'goes on with'} ${deed}${event.of > 1 ? ` (${event.of - event.left} of ${event.of} rounds)` : ', which takes a round'}.`)
    }
    case 'zone': return line('quiet', event.gone ? `${event.name} is gone.` : `${event.name} covers ${event.squares.length} squares.`)
    case 'trap': return line(event.change === 'sprung' ? 'bad' : event.change === 'disarmed' ? 'good' : 'plain', event.change === 'sprung' ? `${event.who === null ? 'Something' : name(event.who)} sets off a trap: ${event.name}!` : event.change === 'disarmed' ? `${event.who === null ? `${event.name} is harmless now` : `${name(event.who)} disarms the ${event.name.toLowerCase()}`}.` : `${event.name} is ready again.`)
    case 'trap-attack': return line(event.outcome === 'miss' ? 'plain' : hurts(event.target),
      `${event.name} ${event.outcome === 'miss' ? 'misses' : event.outcome === 'critical' ? 'scores a critical hit against' : 'hits'} ${name(event.target)} (${event.natural} ${signed(event.bonus)} = ${event.total} vs AC ${event.ac}).`,
      [{ title: `AC ${event.ac}`, parts: event.acParts, total: event.ac }],
      rolled(event, event.ac, 'AC', event.outcome !== 'miss', `${event.name} ${event.outcome === 'miss' ? 'misses' : 'hits'} ${name(event.target)}`))
    case 'item': return event.creature === null ? null : line('quiet', `${name(event.creature)}: ${event.name ?? itemName(event.item)} ${event.change === 'silent' ? 'stays silent, and is not used up' : event.change.replace('-', ' ')}${event.left ? `, ${event.left} ${event.left === 1 ? 'charge' : 'charges'} left` : ''}.`)
    case 'joined': return event.who === event.by ? null : line('plain', `${name(event.who)} appears.`)
    case 'begs': return line('quiet', event.granted ? `${name(event.who)} begs for mercy, and is spared.` : `${name(event.who)} begs for mercy in vain.`)
    case 'left': return line('quiet', event.how === 'escaped' ? `${name(event.who)} gets away.` : event.how === 'let-go' ? `${name(event.who)} comes to their senses and leaves.` : event.how === 'spared' ? `${name(event.who)} drops everything and leaves.` : `${name(event.who)} is gone.`)
    case 'truce': {
      const [a, b] = event.sides.map(sideName) as [string, string]
      return line('turn', { made: `${capital(a)} and ${b} stop fighting each other: there is a worse enemy.`, ending: `Their common enemy has fallen. After this round ${a} and ${b} are enemies again.`, over: `${capital(a)} and ${b} are enemies again.`, broken: event.by === null ? '' : `${name(event.by)} turns against ${sideName(state.creatures[event.by]?.side === event.sides[0] ? event.sides[1] : event.sides[0])}.` }[event.change])
    }
    case 'initiative': return line('quiet', `Initiative: ${event.order.map((e) => `${name(e.creature)} ${e.initiative}`).join(', ')}.`)
    case 'combat-ended': return line('turn', event.outcome === 'fled' ? 'The party has got away.' : event.outcome === 'parted' ? 'The fight is over. They have lost sight of each other.' : `The fight is over. ${event.winner === 'nobody' ? 'Nobody is left standing.' : `${capital(sideName(event.winner))} win.`}`)
    case 'prepared': return line('quiet', `${name(event.who)} prepares other spells${event.waits > 0 ? `. ${event.waits === 1 ? 'One slot waits' : `${event.waits} slots wait`} for the next night` : ''}.`)
    case 'copied': return line('good', `${name(event.who)} copies ${what(event.spell)} into the spellbook.`)
    case 'rested': return line('good', `${event.who.map(name).join(', ')} slept for eight hours.`)
    case 'experience': return line(event.reached === null ? 'quiet' : 'good', `${name(event.who)} gains ${event.amount} experience.${event.reached === null ? '' : ` Level ${event.reached} is within reach.`}`)
    case 'level': return line('good', `${name(event.who)} reaches level ${event.level}: ${what(event.into)}.`)
    case 'leaning': {
      const leaning = content.leaning(event.leaning)
      // What moves enemies is nobody's news.
      if (!leaningShown(leaning, 'after-answer') || state.creatures[event.who]?.side !== 'heroes') return null
      const steps = leaning.steps.filter((s) => event.entered.includes(s.id)).map((s) => ` ${s.name}.`).join('')
      return line(steps ? 'turn' : 'plain', `${name(event.who)} leans towards ${(event.by > 0 ? leaning.high : leaning.low).name} (${signed(event.by)}, now ${event.value}).${steps}${event.alignment ? ` Alignment: ${event.alignment}.` : ''}`)
    }
    // An attack says so itself.
    case 'reacted': return event.cost === 'opportunity' || event.cost === 'readied' ? null : line('plain', `${name(event.who)} reacts: ${event.name}.`)
    case 'countered': return line(hurts(event.caster), event.spell === null ? `The spell of ${name(event.caster)} breaks off. Nobody will ever know what it was.` : `${what(event.spell)} of ${name(event.caster)} is gone before it is there.`)
    case 'note': return line('quiet', `${name(event.who)}: ${what(event.feature)} ${event.text}.`)
    case 'not-free': return line('turn', `${name(event.who)} ${{ flees: 'runs away in fear', comes: 'has to come closer', berserk: 'strikes at whoever is closest', serves: `fights for ${name(event.by)}`, befriended: `takes ${name(event.by)} for a friend and stands aside` }[event.kind]} (${what(event.feature)}${event.by === event.who || event.kind === 'serves' || event.kind === 'befriended' ? '' : `, ${name(event.by)}`}).`)
    case 'lost': return line('bad', event.main ? `${name(event.who)} is losing themselves.` : `${name(event.who)} is lost. They turn against the party.`)
    case 'spent': return null
  }
}

type DamageRow = Extract<GameEvent, { type: 'damage' }>['parts'][number]
/** Dice, bonuses and what the target shrugged off, one row each. They add up to what was taken. */
function damageRows({ label, type, rolled, taken, note, work }: DamageRow, index: number): CountedPart[] {
  const row = (text: string, value: number): CountedPart => ({ value, type: 'untyped', label: text, source: `${index} ${text}`, counts: true })
  const rows: CountedPart[] = []
  if (work) {
    const dice = work.results.reduce((sum, n) => sum + n, 0)
    rows.push(row(`${label}, ${work.dice}${work.times > 1 ? ` ×${work.times}` : ''}: ${work.results.join(', ')}`, dice))
    rows.push(...work.parts.map((p) => (work.times > 1 && p.counts ? { ...p, label: `${p.label} ×${work.times}`, value: p.value * work.times } : p)))
    const rest = rolled - rows.reduce((sum, p) => sum + (p.counts ? p.value : 0), 0)
    if (rest !== 0) rows.push(row('other changes', rest))
  } else rows.push(row(`${label}, ${type}`, rolled))
  if (taken !== rolled) rows.push(row(note ?? 'reduced', taken - rolled))
  return rows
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
