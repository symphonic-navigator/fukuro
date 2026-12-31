// What the player sees of it that a fight begins, goes on and ends: large words, and a color around the edge of the picture.
// Below lies what the settings say, above it the scene, then the scripts of the game, then a show.
import type { Calls, CombatLook, CombatPhase, CombatReason, CombatScript, Edge, GameView, Pages } from '@fukuro/game'
import { withDefaults } from '@fukuro/crpg'
import type { GameState } from '@fukuro/rules'
import { SettingsSchema, type CombatWords } from '@fukuro/story'

export type Banner = NonNullable<Pages['banner']['data']['banner']>
export interface Moment { view: GameView; /** Settings and scene, one on the other. */ words: CombatWords; /** The surprise round runs: `theirs` have not seen it coming, or some of `ours`. */ surprise: 'theirs' | 'ours' | null; /** What a show wants. */ edge: Edge | null; /** Why there is a fight, if the game shows it. */ why?: CombatReason | null; /** Time stands still while the words are there. */ stays?: boolean }
const SECONDS = 2.6
/** Whose surprise it is, as long as the surprise round runs. */
export function surprised({ encounter, creatures }: GameState): Moment['surprise'] {
  return !encounter?.surprise ? null : encounter.unaware.some((id) => creatures[id]?.side === 'heroes') ? 'ours' : 'theirs'
}
/** Whoever has written words of their own for the beginning reads them above the reason. */
const { begin: USUAL, edge: USUAL_EDGE } = SettingsSchema.shape.combat.parse(undefined)
/** The edge while the enemies have not understood yet. A game with an edge of its own keeps it. */
const GOLD = '#d79a2b'
/** The scene above the settings. What a script wants to know is laid over one by one. */
export function wordsAt(settings: CombatWords, scene: Partial<CombatWords> = {}): CombatWords {
  const scripts = { ...settings.scripts }
  for (const [name, given] of Object.entries(scene.scripts ?? {})) scripts[name] = { ...scripts[name], ...given }
  return { ...settings, ...scene, scripts }
}
const inRounds = (rounds: number): string => `After ${rounds} ${rounds === 1 ? 'round' : 'rounds'}`

export class Combat {
  banner: Banner | null = null
  /** Null: the picture has no edge now. */
  edge: Edge | null = null
  #scripts: readonly CombatScript[]
  #calls: Pick<Calls, 'run'>
  #room: () => void
  #count = 0
  #playing: object | null = null
  #fighting = false

  constructor(scripts: readonly CombatScript[], calls: Pick<Calls, 'run'>, /** Asks the dice for their place. */ room: () => void = () => undefined) {
    this.#scripts = scripts
    this.#calls = calls
    this.#room = room
  }
  /** What it looks like at this moment, all things considered. */
  look(phase: CombatPhase, { view, words, surprise, why = null }: Omit<Moment, 'edge'>, rounds = view.round ?? 0): CombatLook {
    const reason = phase === 'begin' && words.reason ? why : null
    const own = words.begin !== USUAL
    const told = (...all: string[]) => all.filter(Boolean).join('. ')
    const ends = phase === 'begin' || phase === 'fight' ? '' : inRounds(rounds)
    // Nothing is worth more to know than this: the reason stands below it.
    const caught = phase === 'begin' && surprise === 'theirs' ? words.surprise : ''
    const usual: CombatLook = {
      ...(phase === 'fight' ? { title: '', sub: '' }
        : caught && !own ? { title: caught, sub: reason ? told(reason.title, reason.sub) : '' }
          : own && phase === 'begin' ? { title: words.begin, sub: told(caught.replace(/\W+$/, ''), reason?.title ?? '', reason?.sub ?? '') }
            : { title: reason ? reason.title : words[phase], sub: reason ? reason.sub : ends || (surprise ? 'Surprise round' : '') }),
      edge: phase === 'fight' && surprise === 'theirs' && words.edge === USUAL_EDGE ? GOLD : words.edge, strength: words.strength,
    }
    return this.#scripts.reduce((below, script) => {
      let said: Partial<CombatLook> | null = null
      this.#calls.run(`the script "${script.name}"`, () => { said = script.look({ phase, game: view, rounds, usual: below, why, params: withDefaults(script.params ?? {}, words.scripts?.[script.name] ?? {}) }) })
      return { ...below, ...(said as Partial<CombatLook> | null) }
    }, usual)
  }
  /** After everything that may have changed. `playing`: the session, another one for each game. Gives back what has just popped up. */
  follow(playing: object | null, now: Moment | null): Banner | null {
    if (playing !== this.#playing) {
      this.#playing = playing
      this.#fighting = false
      this.banner = null
    }
    const fighting = now?.view.mode === 'fight'
    const begins = fighting && !this.#fighting && (now.view.round ?? 1) <= 1
    this.#fighting = fighting
    const { edge, strength } = fighting && !now.edge ? this.look('fight', now) : { edge: 'none', strength: 0 }
    const wanted = now?.edge ?? { color: edge, strength }
    this.edge = wanted.color === 'none' || wanted.strength <= 0 ? null : wanted
    if (!begins) return null
    const { title, sub } = this.look('begin', now)
    return title ? this.pop('begin', title, sub, SECONDS, { ...(now.why && now.words.reason ? { line: now.why.line } : {}), ...(now.stays ? { stays: true } : {}) }) : null
  }
  pop(kind: Banner['kind'], title: string, sub = '', seconds = SECONDS, more: Pick<Banner, 'line' | 'stays'> = {}): Banner {
    this.#room()
    return (this.banner = { id: ++this.#count, kind, title, sub, seconds, ...more })
  }
  /** A die falls where the words stand. Whoever fights has to read it, and the log has the words. */
  giveWay(): void { this.banner = null }
  /** The first one acts, and the words that waited for it go. */
  over(): void { if (this.banner?.stays) this.banner = null }
  clear(id: number): void { if (this.banner?.id === id) this.banner = null }
}
