// Plays with a controller: the left stick points, the right one turns and zooms, the buttons act.
import type { Hit, Stage } from '@fukuro/render'
import type { Studio } from '../studio.ts'
import { PadFocus } from './focus.ts'
import { PadReader, type PadState, type RawPad } from './read.ts'
import { follow, glide, neighbour, settle, type Spot } from './steer.ts'

const TURN = 2.4
const ZOOM = 1.5
/** Share of the distance of the camera that the pointer covers per second. */
const GLIDE = 0.42
/** How long Y must be held to end the turn, in seconds. */
export const HOLD = 0.5
/** After something popped up, a press meant for something else does not count. */
const STARTLED = 0.3
const ACTIONS = '[data-pad=actions]'
const MENU = '[data-pad=menu]'
const ENDING = '[data-pad=ending]'

export class Pilot {
  #studio: Studio
  #stage: Stage
  #reader = new PadReader()
  #focus = new PadFocus()
  #at: Spot
  #hit: Hit | null = null
  #seen: unknown[] = []
  #hold: number | null = null
  #calm = 0
  #dragging = false
  #before = { turn: '', armed: 'null', menu: false, popped: null as Element | null, mode: '' }

  constructor(studio: Studio, stage: Stage) {
    this.#studio = studio
    this.#stage = stage
    this.#at = this.#middle()
  }
  step(pads: readonly (RawPad | null)[], dt: number): void {
    const now = this.#reader.read(pads, dt)
    const { pad } = this.#studio
    if (now.used) {
      if (!pad.active) this.#before.turn = ''
      this.#studio.setPad({ active: true, type: now.type })
    }
    if (!this.#studio.pad.active) return this.#rest()
    this.#calm = Math.max(0, this.#calm - dt)
    this.#look(now, dt)
    this.#notice()
    if (this.#studio.pad.hud) this.#walkButtons(now)
    else this.#pointAndAct(now, dt)
    if (this.#studio.pad.hud) this.#studio.setPad({ words: this.#focus.words })
    this.#show()
  }
  /** Somebody took the mouse. */
  #rest(): void {
    if (!this.#stage.pointing) return
    this.#stage.setPointer(null)
    this.#focus.mark(null)
    this.#studio.setPad({ hud: false, words: null, at: null, holding: false })
    this.#drop()
    this.#hold = null
  }
  #middle(): Spot { return { x: this.#stage.camera.target.x, y: this.#stage.camera.target.z } }

  #look({ right }: PadState, dt: number): void {
    const dialog = document.querySelector('dialog[open]')
    if (dialog) return void dialog.scrollBy(0, right.y * dt * 900)
    const { camera } = this.#stage
    if (right.x) camera.rotate(right.x * TURN * dt, 0)
    if (!right.y) return
    camera.zoom(Math.exp(right.y * ZOOM * dt))
    // Coming closer means closer to what is pointed at.
    this.#pull()
  }

  /** What changed without the controller: a new turn, a question, a menu, the end of the fight. */
  #notice(): void {
    const { commander, mode } = this.#studio
    const before = this.#before
    const popped = PadFocus.asked ?? document.querySelector(ENDING)
    if (mode !== before.mode) {
      before.mode = mode
      before.turn = ''
      this.#leave()
      this.#jump(this.#middle())
    }
    const turn = commander?.actor ? `${commander.session.snapshot.state.encounter!.round} ${commander.actor}` : before.turn
    if (commander?.actor && turn !== before.turn) {
      before.turn = turn
      if (!popped) this.#leave()
      this.#jump(commander.middleOf(commander.actor) ?? this.#at)
    }
    const armed = JSON.stringify(commander?.armed ?? null)
    if (armed !== before.armed) {
      before.armed = armed
      this.#aim()
    }
    if (popped !== before.popped) {
      before.popped = popped
      this.#calm = STARTLED
      if (popped) this.#enter(ENDING)
      else this.#leave()
    }
    const menu = document.querySelector(MENU) !== null
    if (menu !== before.menu) {
      before.menu = menu
      if (menu && this.#studio.pad.hud) this.#focus.enter(MENU)
    }
  }
  /** Something new is armed: the pointer goes to the closest one it can be aimed at. */
  #aim(): void {
    const { commander } = this.#studio
    if (!commander?.armed || !commander.actor) return
    const { kind } = commander.armed
    if (kind === 'step' || kind === 'withdraw' || commander.aiming()?.option.kind === 'self') return
    const targets = commander.targets()
    const own = commander.middleOf(commander.actor)
    const placed = commander.aiming()?.option.kind === 'place'
    // Whoever already points somewhere with an area in mind keeps the place.
    if (placed ? own && Math.hypot(own.x - this.#at.x, own.y - this.#at.y) > 1.5 : targets.includes(commander.hitAt(this.#at).actor ?? '')) return
    const at = targets[0] ? commander.middleOf(targets[0]) : null
    if (at) this.#jump(at)
  }
  #jump(to: Spot): void {
    this.#at = { ...to }
    this.#pull()
  }
  #pull(): void {
    const { camera } = this.#stage
    const { x, y } = follow(this.#middle(), this.#at, camera.distance * 0.16)
    camera.look(x, y)
  }

  // ---- buttons on the screen ----

  #enter(...places: string[]): void {
    this.#drop()
    this.#hold = null
    this.#studio.setStepping(false)
    if (this.#focus.enter(...places)) this.#studio.setPad({ hud: true, holding: false })
  }
  #leave(): void {
    this.#focus.mark(null)
    this.#studio.setPad({ hud: false, words: null })
  }
  #walkButtons(now: PadState): void {
    const asked = PadFocus.asked
    this.#focus.keep(ENDING, ACTIONS)
    if (now.nav) this.#focus.move(now.nav)
    if (now.pressed.has('a') && this.#calm === 0) {
      const it = this.#focus.element
      const done = it !== null && it.closest(`${ACTIONS}, ${MENU}`) !== null && !it.matches('[aria-expanded], select, input, :disabled')
      this.#focus.press()
      if (done) this.#leave()
    } else if (now.pressed.has('b')) {
      const open = document.querySelector<HTMLElement>(`${ACTIONS} [aria-expanded=true]`)
      if (asked instanceof HTMLDialogElement) asked.close()
      else if (asked) return
      else if (open) {
        open.click()
        this.#focus.mark(open)
      } else this.#leave()
    } else if (now.pressed.has('x') && !asked) this.#leave()
  }

  // ---- the table ----

  #pointAndAct(now: PadState, dt: number): void {
    const { commander, editor } = this.#studio
    const { camera } = this.#stage
    if (now.left.x || now.left.y) {
      camera.loose = true
      // The camera went somewhere else meanwhile: go on from what is in the picture.
      const middle = this.#middle()
      if (Math.hypot(middle.x - this.#at.x, middle.y - this.#at.y) > camera.distance * 0.4) this.#at = middle
      const size = (this.#studio.session?.scene ?? editor.scene).size
      this.#at = glide(this.#at, now.left, camera.yaw, dt * camera.distance * GLIDE * (this.#hit?.actor ? 0.6 : 1), size)
      this.#pull()
    } else if (commander) {
      const { encounter, creatures } = commander.session.snapshot.state
      const around = Object.keys(encounter?.positions ?? {}).filter((id) => creatures[id] && !creatures[id].dead).flatMap((id) => {
        const at = commander.middleOf(id)
        const corner = encounter!.positions[id]!
        return at ? [{ ...at, reach: at.x - corner.x + 0.3 }] : []
      })
      const goal = settle(this.#at, around, commander.aimsAtCorner())
      const f = 1 - Math.exp(-dt * 14)
      const near = Math.hypot(goal.x - this.#at.x, goal.y - this.#at.y) < 0.01
      this.#at = near ? goal : { x: this.#at.x + (goal.x - this.#at.x) * f, y: this.#at.y + (goal.y - this.#at.y) * f }
    }
    this.#point()
    if (commander) this.#fight(now, dt)
    else this.#build(now, dt)
    if (this.#studio.pad.hud) return
    if (now.pressed.has('x') || (['up', 'down', 'left', 'right'] as const).some((d) => now.pressed.has(d))) this.#enter(ACTIONS, 'aside')
    else if (now.pressed.has('start')) this.#enter('header')
    else if (now.pressed.has('back')) document.querySelector<HTMLElement>('[data-pad=help]')?.click()
    else if (now.pressed.has('rt')) this.#studio.toggleDetails(this.#hit?.actor ?? null)
  }
  #point(): void {
    const { commander } = this.#studio
    const seen = [this.#at.x, this.#at.y, commander?.session.snapshot.state, this.#studio.mode, commander ? null : this.#stage.camera.camera.position.length()]
    if (this.#hit && seen.every((value, i) => value === this.#seen[i])) {
      if (commander && commander.hit !== this.#hit) commander.point(this.#hit)
      return
    }
    this.#seen = seen
    if (commander) this.#hit = commander.hitAt(this.#at)
    else {
      const { x, y } = this.#stage.toScreen(this.#at)
      this.#hit = this.#stage.pick(x, y, true)
    }
    this.#studio.point(this.#hit)
  }
  #fight(now: PadState, dt: number): void {
    const commander = this.#studio.commander!
    const { actor } = commander
    this.#studio.setStepping(now.held.has('lt'))
    if (now.pressed.has('a') && this.#calm === 0) {
      if (this.#hit?.actor) this.#studio.inspect(this.#hit.actor)
      commander.click(this.#hit, this.#studio.stepping)
    }
    if (now.pressed.has('b')) commander.cancel()
    for (const [button, way] of [['lb', -1], ['rb', 1]] as const) {
      if (!now.pressed.has(button)) continue
      const next = neighbour(commander.targets(), commander.hitAt(this.#at).actor, way)
      const at = next && commander.middleOf(next)
      if (at) this.#jump(at)
    }
    if (now.pressed.has('ls') && actor) {
      this.#at = commander.middleOf(actor) ?? this.#at
      this.#stage.camera.look(this.#at.x, this.#at.y)
    }
    if (now.pressed.has('y') && !actor) return commander.session.skip()
    if (now.pressed.has('y') && commander.chosen.length > 0) return commander.confirm()
    if (this.#held(now, dt) && actor) commander.order({ type: 'end-turn', actor })
  }
  #build(now: PadState, dt: number): void {
    const { editor } = this.#studio
    if (now.pressed.has('a') && this.#hit) this.#dragging = editor.press(this.#hit, this.#hit.actor)
    if (now.released.has('a')) {
      if (this.#dragging) this.#drop()
      else if (this.#hit) editor.click(this.#hit)
    }
    if (now.pressed.has('b')) editor.tool.type === 'select' ? editor.select(null) : editor.use({ type: 'select' })
    if (now.pressed.has('lb')) editor.turn(-15)
    if (now.pressed.has('rb')) editor.turn(15)
    if (this.#held(now, dt)) this.#studio.play()
  }
  #drop(): void {
    if (this.#dragging) this.#studio.editor.release()
    this.#dragging = false
  }
  /** True once, when Y has been held long enough. */
  #held(now: PadState, dt: number): boolean {
    if (now.pressed.has('y')) this.#hold = 0
    if (!now.held.has('y')) this.#hold = null
    else if (this.#hold !== null) this.#hold += dt
    const done = this.#hold !== null && this.#hold >= HOLD
    if (done) this.#hold = null
    this.#studio.setPad({ holding: this.#hold !== null })
    return done
  }
  #show(): void {
    const { hud } = this.#studio.pad
    // A creature that is pointed at has a ring of its own.
    this.#stage.setPointer(hud || this.#hit?.actor ? null : this.#at)
    this.#stage.pointing = true
    this.#studio.setPad({ at: hud ? null : this.#stage.toScreen(this.#at) })
    // While the buttons are in hand, nothing is pointed at.
    if (hud && this.#studio.commander?.hit) this.#studio.point(null)
  }
}
