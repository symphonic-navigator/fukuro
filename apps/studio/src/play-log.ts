// Follows the play and writes it into the play log: orders, dice as they fall, lines of the combat log, talks, turns, fights, errors.
// It only watches. Nothing in the game knows of it, and nothing depends on it.
import { currentActor, look, type Content, type GameState } from '@fukuro/rules'
import type { LogLine } from '@fukuro/crpg'
import { hearConsole, type PlayLog, type Recorder } from '@fukuro/blackbox'
import type { Falling } from './game/tray.ts'
import type { Message } from './game/messages.ts'
import type { Said } from './story/tale.ts'

/** What it looks at. The Studio is one, and so is a table in a test. */
export interface Watched {
  readonly mode: 'edit' | 'play'
  readonly paused: boolean
  /** The page or the wheel that is open. */
  readonly reading?: string | null
  readonly notice: { text: string; bad: boolean } | null
  readonly bark: { who: string | null; text: string } | null
  readonly session: { readonly real: { state: GameState; log: readonly LogLine[]; question: { decider: string; prompt: string; kind: string; options: readonly { id: string }[] } | null }; readonly messages: { readonly all: readonly Message[] } } | null
  readonly tale: { readonly fighting: boolean; readonly talk: unknown; readonly asking: unknown; readonly showing: boolean; readonly lines: readonly Said[]; readonly goods: unknown; readonly map: unknown; readonly company: unknown; readonly night: unknown; readonly inRounds: boolean; readonly halts: number } | null
  /** What the browser counts about its sound output, null if it does not. */
  readonly soundOutput: { gaps: number; seconds: number; behind: number } | null
  readonly tray: { readonly lanes: readonly (readonly Falling[])[] }
  readonly backstage: { readonly combat: { readonly banner: { id: number; title: string; sub: string } | null } }
  readonly stage: { readonly frames: number; readonly drawn: { width: number; height: number }; readonly effort: number; readonly backend: string } | null
  readonly drawnWith: string
  readonly recorder: Pick<Recorder, 'told' | 'heard'>
  subscribe(listener: () => void): () => void
  saveText(slim?: boolean): string | null
}
const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)
/** So many lines at once are those of a loaded game. They were written down when they happened. */
const OLD = 40
/** Seconds between two lines about how fast the pictures come. */
const PACE = 15

/** How everybody in a fight stands: life, and the square. */
export function standing(state: GameState, content: Content): string[] {
  const { encounter } = state
  if (!encounter) return []
  return look(state, content, (w) => Object.entries(encounter.positions).flatMap(([id, at]) => {
    const creature = state.creatures[id]
    return creature ? [`${creature.name} (${id}) ${w.hp(id)}/${w.stat(id, 'hp').total} at ${at.x},${at.y}${creature.dead ? ', dead' : w.isUp(id) ? '' : ', down'}`] : []
  }))
}
function dieWords(die: Falling, state: GameState | undefined): string {
  const name = (id: string) => state?.creatures[id]?.name ?? id
  const goal = die.goal === null ? '' : ` against ${die.against} ${die.goal}`
  return `${name(die.who)}${die.target === null ? '' : ` → ${name(die.target)}`}: ${die.what}, ${die.title}: ${die.natural} ${signed(die.bonus)} = ${die.total}${goal}. ${die.word}`
}

/** Begins to write. Gives back how to end it. */
export function followPlay(studio: Watched, log: PlayLog, content: Content): () => void {
  let session: Watched['session'] = null
  let [seq, line, die, message, banner, halts] = [-1, 0, 0, 0, 0, 0]
  let [doing, turn, question, notice, bark] = ['', '', '', '', '']
  let fight: object | string | null = null
  function follow(): void {
    const { tale, tray } = studio
    if (studio.session !== session) {
      session = studio.session
      ;[seq, line, message, turn, question, fight] = [-1, 0, 0, '', '', null]
      const lines = session?.real.log ?? []
      if (lines.length > OLD) seq = lines.at(-1)!.seq
    }
    const state = session?.real.state
    const encounter = state?.encounter ?? null
    const fighting = encounter !== null && encounter.winner === null && (!tale || tale.fighting)
    const now = studio.mode === 'edit' ? 'building' : !session ? 'nothing' : fighting ? 'fighting' : tale?.showing ? 'a scene plays' : tale?.asking ? 'asked' : tale?.talk ? 'talking' : tale?.goods ? 'goods' : tale?.map ? 'map' : tale?.company ? 'camp' : tale?.night ? 'night' : 'walking'
    const words = `${now}${now === 'walking' && tale?.inRounds ? ', round by round' : ''}${studio.reading ? `, ${studio.reading}` : ''}${studio.paused ? ', paused' : ''}`
    if (words !== doing) log.note('now', doing = words)
    // Another tale counts from the beginning.
    const halted = tale?.halts ?? 0
    if (halted > halts) log.note('note', 'Nobody gets any further in this round')
    halts = halted
    if (fighting && fight === null) {
      fight = 'on'
      log.note('fight', 'A fight begins', { standing: standing(state!, content) })
      const text = studio.saveText(true)
      if (text) log.game(text, 'a fight begins')
    } else if (!fighting && fight !== null) {
      fight = null
      log.note('fight', `The fight is over. Winner: ${encounter?.winner ?? 'none'}${encounter?.outcome ? `, ${encounter.outcome}` : ''}`, encounter ? { standing: standing(state!, content) } : {})
    }
    if (fighting) {
      const actor = currentActor(encounter)
      const key = `${encounter.round} ${actor}`
      if (actor !== null && key !== turn) {
        turn = key
        log.note('turn', `Round ${encounter.round}: ${state!.creatures[actor]?.name ?? actor}`, { standing: standing(state!, content) })
      }
    }
    // The newest lines stand at the end, and nothing is looked at twice.
    const fresh: LogLine[] = []
    for (const it of (session?.real.log ?? []).toReversed()) { if (it.seq <= seq) break; fresh.unshift(it) }
    for (const { text, because, details } of fresh) {
      const sums = details.map(({ title, die: natural, parts, total, note }) => `${title}:${natural === undefined ? '' : ` ${natural}`}${parts.filter((p) => p.value !== 0).map((p) => ` ${signed(p.value)} ${p.label}${p.counts ? '' : ' (does not count)'}`).join('')}${total === undefined ? '' : ` = ${total}`}${note ? ` (${note})` : ''}`)
      log.note('log', text, { ...(because?.length ? { because } : {}), ...(sums.length > 0 ? { sums } : {}) })
    }
    seq = fresh.at(-1)?.seq ?? seq
    for (const it of tray.lanes.flat().filter((d) => d.id > die).sort((a, b) => a.id - b.id)) log.note('die', dieWords(it, state))
    die = Math.max(die, ...tray.lanes.flat().map((d) => d.id))
    for (const it of tale?.lines ?? []) if (it.id > line) { line = it.id; log.note(it.kind === 'mine' ? 'answer' : 'said', it.name ? `${it.name}: ${it.text}` : it.text) }
    // Everything else the player is told stands in the log already.
    for (const it of session?.messages.all ?? []) if (it.id > message) { message = it.id; if (it.kind === 'bad') log.note('refused', [it.title, it.text].filter(Boolean).join(': ')) }
    const open = session?.real.question
    const asks = open ? `${state!.creatures[open.decider]?.name ?? open.decider}: ${open.kind}, ${open.prompt} (${open.options.map((o) => o.id).join(', ')})` : ''
    if (asks !== question && (question = asks)) log.note('question', asks)
    const said = studio.notice?.text ?? ''
    if (said !== notice && (notice = said)) log.note('notice', said)
    const passing = studio.bark ? `${studio.bark.who ?? ''}: ${studio.bark.text}` : ''
    if (passing !== bark && (bark = passing)) log.note('bark', passing)
    const large = studio.backstage.combat.banner
    // It waits until the dice are gone.
    if (large && tray.lanes.length === 0 && large.id !== banner) { banner = large.id; log.note('banner', [large.title, large.sub].filter(Boolean).join('. ')) }
  }
  /** A fault in here is worth a line, and never worth the game. */
  const troubles = new Set<string>()
  const safely = (work: () => void) => { try { work() } catch (error) { if (!troubles.has(String(error))) { troubles.add(String(error)); log.note('trouble', `The log itself: ${String(error)}`) } } }
  const before = studio.recorder.heard
  studio.recorder.heard = (report) => {
    safely(() => {
      log.note('error', `${report.kind} in "${report.step}": ${report.text}`, { report: report.id, ...(report.stack ? { stack: report.stack } : {}), before: report.crumbs.slice(-10) })
      const text = report.kind === 'error' && studio.mode === 'play' ? studio.saveText(true) : null
      if (text) log.game(text, report.text.slice(0, 200))
    })
    before?.(report)
  }
  studio.recorder.told = (text) => log.note(text.startsWith('{') ? 'order' : 'note', text)
  // What a graphics chip could not do stands nowhere else.
  const deaf = hearConsole((voice, text) => log.note('console', `${voice}: ${text}`))
  const end = studio.subscribe(() => safely(follow))
  safely(follow)
  let [frames, at, since] = [0, performance.now(), 0]
  let heard = { gaps: 0, seconds: 0 }
  const timer = setInterval(() => {
    log.tick()
    const output = studio.soundOutput
    if (output && output.gaps > heard.gaps) log.note('sound', `${output.gaps - heard.gaps} gaps in the sound, ${((output.seconds - heard.seconds) * 1000).toFixed(0)} ms together: the machine was too late`)
    if (output) heard = output
    if (++since < PACE || document.hidden || !studio.stage) return
    const { stage } = studio
    const [count, time] = [stage.frames, performance.now()]
    if (frames > 0 && studio.mode === 'play' && count > frames) log.note('pace', `${(((count - frames) * 1000) / (time - at)).toFixed(1)} pictures a second, ${studio.drawnWith}, ${stage.drawn.width} × ${stage.drawn.height}, ${stage.backend}, ${stage.effort.toFixed(1)} ms script${output ? `, sound ${(output.behind * 1000).toFixed(0)} ms behind` : ''}`)
    ;[frames, at, since] = [count, time, 0]
  }, 1000)
  const leave = () => { if (document.hidden) void log.flush() }
  const close = () => void log.flush()
  document.addEventListener('visibilitychange', leave)
  addEventListener('pagehide', close)
  return () => {
    clearInterval(timer)
    end()
    deaf()
    studio.recorder.told = null
    studio.recorder.heard = before
    document.removeEventListener('visibilitychange', leave)
    removeEventListener('pagehide', close)
  }
}
