// Plays with a controller: the left stick points, the right one turns and zooms, the buttons act.
// What a button does stands in the tables of deeds below, and the line of hints is made from the same tables.
import type { Hit, Stage } from '@fukuro/render'
import { DeedRunner, hintsOf, PadFocus, PadReader, resolve, wheelIndex, type Deeds, type Layer, type PadState, type RawPad } from '@fukuro/ui'
import type { WheelKind } from '../game/desk.ts'
import { menuItems } from '../game/menu.ts'
import type { Studio } from '../studio.ts'
import type { Atlas } from '../story/atlas.ts'
import type { Counter, Side } from '../story/goods.ts'
import { USE_WORDS, type Tale } from '../story/tale.ts'
import { drawn, follow, glide, neighbour, settle, type Spot } from './steer.ts'

const TURN = 2.4
const ZOOM = 1.5
/** Share of the distance of the camera that the pointer covers per second. */
const GLIDE = 0.42
/** After something popped up, a press meant for something else does not count. */
const STARTLED = 0.3
/** How long a trigger is held until its wheel opens. */
const WHEEL = 0.22
const BAR = '[data-pad=bar]'
const TOOLS = '[data-pad=dock]'
const WINDOW = '[data-ui-window]'
const ENDING = '[data-pad=ending]'
const WAYS = ['up', 'down', 'left', 'right'] as const
const nothing = Object.fromEntries(WAYS.map((way) => [way, { words: '', quiet: true }])) as Deeds

export class Pilot {
  #studio: Studio
  #stage: Stage
  #reader = new PadReader()
  #focus = new PadFocus()
  #runner = new DeedRunner()
  #at: Spot
  /** The story, while nobody fights in it. */
  get #roaming() { const { tale } = this.#studio; return tale && !tale.fighting ? tale : null }
  #hit: Hit | null = null
  /** Something farther away that was picked with the shoulder buttons. */
  #picked: Hit | null = null
  #seen: unknown[] = []
  #calm = 0
  /** What was open before the controller was picked up. Whoever presses then has seen it already. */
  #idle: Element | null = null
  /** Between the fights the left stick walks, or moves the pointer. Pressing it changes over. */
  #stick: 'move' | 'pointer' = 'move'
  /** How high the ground below the pointer is: on a bridge or below it. */
  #height = 0
  #dragging = false
  /** Where in the book something was taken, to go back there. */
  #taken: HTMLElement | null = null
  #before = { turn: '', armed: 'null', page: null as string | null, popped: null as Element | null, mode: '' }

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
    this.#notice()
    const wheel = this.#studio.desk?.wheel
    if (wheel) this.#spin(wheel.kind, now)
    else {
      const { tale } = this.#studio
      if (tale?.map) this.#chart(tale.map, now, dt)
      else this.#look(now, dt)
      if (tale?.map) tale.steer(null)
      else if (this.#studio.pad.hud) this.#walk(now)
      else this.#point(now, dt)
    }
    const deeds = resolve(this.#layers())
    this.#runner.step(deeds, now, dt)
    if (now.released.has('a')) this.#drop()
    this.#show()
    // After a press other things may be possible already.
    this.#studio.setPad({ hints: hintsOf(resolve(this.#layers())), holding: this.#runner.holding === 'y' ? 'y' : null, slot: this.#studio.pad.hud ? this.#slot() : null, words: this.#studio.pad.hud && (this.#slot() === null || this.#studio.desk?.page) ? this.#focus.words : null })
  }
  /** Somebody took the mouse. */
  #rest(): void {
    this.#idle = PadFocus.asked
    this.#roaming?.steer(null)
    if (!this.#stage.pointing) return
    this.#before.popped = null
    this.#stage.setPointer(null)
    this.#focus.mark(null)
    this.#studio.desk?.setWheel(null)
    this.#studio.setPad({ hud: false, slot: null, words: null, at: null, holding: null, hints: [] })
    this.#drop()
    this.#runner.forget()
  }
  #middle(): Spot { return { x: this.#stage.camera.target.x, y: this.#stage.camera.target.z } }

  #look({ right }: PadState, dt: number): void {
    const scrolling = document.querySelector('dialog[open]') ?? document.querySelector('.talk-said') ?? document.querySelector('.ui-window-body, .goods-side:has([data-pad-on]) .goods-list') ?? this.#focus.element?.closest('aside')?.querySelector('[role=log], .overflow-y-auto')
    if (scrolling) return void scrolling.scrollBy(0, right.y * dt * 900)
    const { camera } = this.#stage
    if (right.x) camera.rotate(right.x * TURN * dt, 0)
    if (!right.y) return
    camera.zoom(Math.exp(right.y * ZOOM * dt))
    // Coming closer means closer to what is pointed at.
    this.#pull()
  }

  /** The map: the left stick moves the pointer, and the view comes along. The right one comes closer. */
  #chart(map: Atlas, { left, right }: PadState, dt: number): void {
    if (right.y) map.zoomBy(Math.exp(-right.y * ZOOM * dt), map.pointer)
    if (!left.x && !left.y) return
    const pace = (dt * Math.max(...map.map.size) * 0.45) / map.view.zoom
    map.move(left.x * pace, left.y * pace)
  }
  /** What changed without the controller: a new turn, a question, a window, the end of the fight. */
  #notice(): void {
    const { commander, desk, mode, tale } = this.#studio
    const roaming = this.#roaming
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
      // Whoever chose another hero from the bar wants to go on in the bar.
      if (!popped && !desk?.page && !this.#inBar()) this.#leave()
      this.#jump(commander.middleOf(commander.actor) ?? this.#at)
    }
    if (roaming?.roaming && before.turn !== `roaming ${roaming.leader}`) {
      before.turn = `roaming ${roaming.leader}`
      const at = roaming.leader && roaming.middleOf(roaming.leader)
      if (at && !this.#inBar() && !desk?.page) this.#home(roaming)
    }
    const armed = JSON.stringify(roaming ? roaming.armed || null : commander?.armed ?? null)
    if (armed !== before.armed) {
      before.armed = armed
      if (armed !== 'null' && this.#inBar()) this.#leave()
      if (!roaming) this.#aim()
    }
    if (popped !== before.popped) {
      before.popped = popped
      this.#calm = popped && popped === this.#idle ? 0 : STARTLED
      this.#idle = null
      if (popped) this.#enter('[data-first]', ENDING)
      else if (!desk?.page && !tale?.journalOpen && !tale?.goods && !tale?.map && !tale?.company) this.#leave()
    }
    const page = document.querySelector(WINDOW) ? `${tale?.goods ? 'goods' : tale?.map ? 'map' : tale?.company ? 'company' : tale?.journalOpen ? 'journal' : desk?.page} ${desk?.selected}` : null
    if (page !== before.page) {
      const opened = before.page === null || before.page.split(' ')[0] !== page?.split(' ')[0]
      before.page = page
      // The map has a pointer of its own.
      if (page === null || tale?.map) this.#leave()
      else if (opened || !this.#focus.element?.isConnected) this.#enter('[data-ui-start]', '.ui-window-body', WINDOW)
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

  // ---- what the buttons do ----

  #layers(): Layer[] {
    const { menu } = this.#studio
    if (!menu) return this.#play()
    const start = { words: 'Menu', quiet: true, run: () => menu.toggle() }
    if (menu.showing) return [{ name: 'menu', stops: true, deeds: { ...this.#buttons().deeds, ...(PadFocus.asked ? {} : { a: { words: 'Go on', run: () => { if (this.#calm === 0) menu.back() } } }), start: { ...start, words: 'Play' }, b: { words: 'Back', run: () => menu.back() } } }]
    return [...this.#play(), { name: 'around', deeds: { start } }]
  }
  #play(): Layer[] {
    const { desk, commander } = this.#studio
    const common: Layer = { name: 'everywhere', deeds: {
      start: { words: 'Top', quiet: true, run: () => this.#enter('header') },
      back: { words: 'Help', quiet: true, run: () => document.querySelector<HTMLElement>('[data-pad=help]')?.click() },
    } }
    if (desk?.wheel) return [{ name: 'wheel', stops: true, deeds: { 'left-stick': { words: 'Choose' }, a: { words: 'Take it', run: () => this.#choose() }, b: { words: 'Never mind', run: () => desk.setWheel(null) } } }]
    if (!commander || !desk) return this.#studio.pad.hud ? [common, this.#editing(), this.#buttons()] : [common, this.#editing()]
    const roaming = this.#roaming
    if (roaming?.showing) return [{ name: 'sequence', stops: true, deeds: { ...nothing, a: { words: 'Skip', run: () => { if (this.#calm === 0) roaming.skip() } }, b: { words: 'Skip', quiet: true, run: () => roaming.skip() } } }]
    const table = [common, roaming ? this.#roam(roaming) : this.#table()]
    if (roaming?.night) return [...table, { name: 'night', stops: true, deeds: { ...nothing, 'left-stick': { words: '', quiet: true }, a: { words: 'Get up', run: () => { if (this.#calm === 0) void roaming.wake() } }, b: { words: '', run: () => void roaming.wake() } } }]
    if (roaming?.map && !PadFocus.asked) return [...table, this.#mapped(roaming, roaming.map)]
    if (!this.#studio.pad.hud) return table
    if (PadFocus.asked?.dataset['story'] && roaming) return [...table, this.#talk(roaming)]
    if (PadFocus.asked) return [...table, { ...this.#buttons(), stops: true }]
    if (this.#studio.tale?.journalOpen) return [...table, { name: 'journal', stops: true, deeds: { ...this.#buttons().deeds, 'right-stick': { words: 'Scroll' }, b: { words: 'Close', run: () => this.#studio.tale?.showJournal(false) } } }]
    if (this.#studio.tale?.company) return [...table, { name: 'company', stops: true, deeds: { ...this.#buttons().deeds, 'right-stick': { words: 'Scroll', quiet: true }, b: { words: 'Close', run: () => this.#studio.tale?.showCompany(false) } } }]
    if (this.#studio.tale?.goods) return [...table, this.#goods(this.#studio.tale.goods)]
    if (desk.page) return [...table, this.#window()]
    return this.#inBar() ? [...table, this.#bar()] : [...table, this.#buttons()]
  }
  /** Between the fights: walk, talk, open. */
  #roam(tale: Tale): Layer {
    const desk = this.#studio.desk!
    const enter = { words: '', quiet: true, run: () => this.#enter(BAR, TOOLS) }
    const aim = tale.aim(this.#hit)
    const next = (way: 1 | -1) => ({ words: 'Next one', run: () => {
      const marks = tale.marks().sort((a, b) => a.point!.x - b.point!.x || a.point!.y - b.point!.y)
      const here = marks.findIndex((m) => m.actor === (this.#hit?.actor ?? null) && Math.hypot(m.point!.x - this.#at.x, m.point!.y - this.#at.y) < 0.6)
      const id = neighbour(marks.map((_, i) => String(i)), here < 0 ? null : String(here), way)
      if (id === null) return
      this.#picked = marks[Number(id)]!
      this.#height = this.#picked.point!.height ?? 0
      this.#jump(this.#picked.point!)
    } })
    const use = aim?.do === 'use' && aim.uses.length > 0 ? USE_WORDS[aim.uses[0]!] : 'Look at it'
    return { name: 'roaming', deeds: {
      back: { words: 'Map', run: () => tale.showMap(true) },
      'left-stick': { words: this.#stick === 'move' ? 'Walk' : 'Point' },
      a: { words: !this.#hit || !aim || aim.do === 'nothing' ? '' : tale.armed || aim.do === 'attack' ? 'Attack' : aim.do === 'talk' ? 'Talk' : aim.do === 'use' ? use : aim.do === 'search' ? 'Search' : aim.do === 'company' ? 'Rest, or choose' : aim.do === 'open' ? 'Have a look' : 'Go there', run: () => { if (this.#calm === 0 && this.#hit) { const hit = this.#hit; this.#picked = null; void tale.click(hit) } } },
      b: { words: tale.armed || this.#picked ? 'Never mind' : '', run: () => { tale.arm(false); this.#home(tale) } },
      x: { words: 'Party', run: enter.run }, up: { words: tale.inRounds ? 'Time runs again' : 'Round by round', run: () => tale.setRounds() }, down: { words: tale.sneaking ? 'Walk upright' : 'Sneak', run: () => tale.sneak() }, left: enter, right: enter,
      y: tale.inRounds ? { words: 'End round', run: () => tale.endRound() } : tale.busy || tale.walking ? { words: 'Skip', run: () => tale.skip() } : { words: 'Journal', run: () => tale.showJournal(true) },
      lb: next(-1), rb: next(1),
      lt: { words: 'Next hero', run: () => desk.next(), hold: { words: 'Party', after: WHEEL, run: () => desk.setWheel({ kind: 'party', picked: null }) } },
      rt: { words: '', hold: { words: 'Menu', after: WHEEL, run: () => desk.setWheel({ kind: 'menu', picked: null }) } },
      ls: { words: this.#stick === 'move' ? 'Pointer' : 'Move', run: () => this.#changeStick(tale) },
      rs: { words: 'Back to the party', quiet: true, run: () => this.#home(tale) },
    } }
  }
  /** The shoulder buttons do nothing here: they are kept for going from page to page. */
  #mapped(tale: Tale, map: Atlas): Layer {
    const { chosen, floor, map: { floors } } = map
    const quest = chosen?.quest ?? null
    const close = () => tale.showMap(false)
    const climb = (by: 1 | -1) => ({ words: '', quiet: true, run: () => map.climb(by) })
    return { name: 'map', stops: true, deeds: {
      ...nothing, 'left-stick': { words: 'Point' }, 'right-stick': { words: 'Closer' }, dpad: { words: floors.length > 1 ? 'Places, floors' : 'Places' },
      left: { words: '', quiet: true, run: () => map.step(-1) }, right: { words: '', quiet: true, run: () => map.step(1) }, up: floors[floor + 1] ? climb(1) : { words: '', quiet: true }, down: floor > 0 ? climb(-1) : { words: '', quiet: true },
      a: { words: chosen || map.place ? 'Walk there' : '', run: () => { if (this.#calm === 0) void tale.goOnMap() } },
      y: { words: quest === null ? '' : tale.following?.quest === quest ? 'No arrow' : 'Show the way', run: () => tale.followMark() },
      b: { words: 'Close', run: close }, back: { words: 'Close', quiet: true, run: close },
    } }
  }
  /** The bag, and what lies beside it. */
  #goods(goods: Counter): Layer {
    const on = this.#focus.element?.closest<HTMLElement>('[data-side]')?.dataset['side']
    const side: Side = on === 'there' ? 'there' : 'bag'
    const cross = (to: Side) => ({ words: 'Other side', quiet: goods.beside.kind === 'nothing', run: () => void this.#focus.enter(`[data-side=${to}] .goods-list`, `[data-side=${to}]`) })
    return { name: 'goods', stops: true, deeds: {
      ...nothing, dpad: { words: 'Choose' }, a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } },
      b: { words: 'Close', run: () => goods.close() }, x: { words: 'Order', run: () => goods.resort(side) },
      y: goods.beside.kind === 'shop' ? { words: goods.canUndo ? 'Undo' : '', run: () => goods.undo() } : { words: goods.canTakeAll ? 'Take all' : '', run: () => { if (goods.canTakeAll) goods.takeAll() } },
      lb: cross('there'), rb: cross('bag'),
    } }
  }
  /** Answers in a conversation. */
  #talk(tale: Tale): Layer {
    return { name: 'talk', stops: true, deeds: {
      ...nothing, dpad: { words: 'Choose' },
      a: tale.busy ? { words: 'Skip', run: () => tale.skip() } : { words: 'Say it', run: () => { if (this.#calm === 0) this.#focus.press() } },
      b: { words: tale.asking ? '' : 'Walk away', run: () => void tale.leave() },
    } }
  }
  #table(): Layer {
    const { desk, commander } = this.#studio
    const { actor, armed, chosen, session } = commander!
    const enter = { words: '', quiet: true, run: () => this.#enter(BAR, 'aside', TOOLS, ENDING) }
    const name = this.#hit?.actor ? session.snapshot.shown.creatures[this.#hit.actor]?.name : null
    const panels: Deeds = {
      lt: { words: 'Next hero', run: () => desk!.next(), hold: { words: 'Party', after: WHEEL, run: () => desk!.setWheel({ kind: 'party', picked: null }) } },
      rt: { words: name ? `Look at ${name}` : '', run: () => this.#studio.toggleDetails(this.#hit?.actor ?? null), hold: { words: 'Menu', after: WHEEL, run: () => desk!.setWheel({ kind: 'menu', picked: null }) } },
      x: { words: 'Skills', run: enter.run }, up: enter, down: enter, left: enter, right: enter,
      ls: { words: 'Back to the acting one', quiet: true, run: () => { if (actor) (this.#at = commander!.middleOf(actor) ?? this.#at, this.#stage.camera.look(this.#at.x, this.#at.y)) } },
    }
    if (!actor) return { name: 'watching', deeds: { ...panels, y: { words: session.snapshot.busy ? 'Skip' : '', run: () => session.skip() } } }
    const target = (way: 1 | -1) => ({ words: 'Next target', run: () => {
      const next = neighbour(commander!.targets(), commander!.hitAt(this.#at).actor, way)
      const at = next && commander!.middleOf(next)
      if (at) this.#jump(at)
    } })
    const end = { words: 'End turn', run: () => commander!.order({ type: 'end-turn', actor }) }
    return { name: 'table', deeds: {
      ...panels,
      a: { words: armed ? 'There' : 'Go or strike', run: () => {
        if (this.#calm > 0) return
        if (this.#hit?.actor) this.#studio.inspect(this.#hit.actor)
        commander!.click(this.#hit)
      } },
      b: { words: armed || session.score.open ? 'Take back' : '', run: () => void (commander!.cancel() || session.score.undo()) },
      y: session.score.open
        ? { words: chosen.length > 0 ? 'Do it' : 'Play', run: () => { if (chosen.length > 0) commander!.confirm(); else void session.score.play() } }
        : { words: chosen.length > 0 ? 'Do it' : '', run: () => { if (chosen.length > 0) commander!.confirm() }, hold: end },
      lb: target(-1), rb: target(1),
      rs: { words: '5-foot step', run: () => commander!.arm({ kind: 'step' }) },
    } }
  }
  #slot(): number | null {
    const slot = this.#focus.element?.dataset['slot']
    return slot === undefined ? null : Number(slot)
  }
  #inBar(): boolean { return this.#studio.pad.hud && this.#focus.element?.closest(TOOLS) != null }
  /** Below the table: the bar and what stands beside it. */
  #bar(): Layer {
    const desk = this.#studio.desk!
    const slot = this.#slot()
    const about = slot !== null && desk.selected ? desk.slots(desk.selected)[slot] : null
    return { name: 'bar', deeds: {
      ...nothing,
      'left-stick': { words: '', quiet: true }, dpad: { words: 'Choose' },
      a: { words: slot === null ? 'Press' : about ? 'Use' : '', run: () => {
        if (this.#calm > 0) return
        if (slot === null) this.#focus.press()
        else if (desk.use(slot)) this.#leave()
      } },
      b: { words: 'Back', run: () => this.#leave() },
      x: { words: 'Book', run: () => (about ? desk.openAt(about) : desk.open()) },
      lb: { words: 'Other hero', run: () => desk.next(-1) }, rb: { words: 'Other hero', run: () => desk.next(1) },
      rt: { words: '', hold: { words: 'Menu', after: WHEEL, run: () => desk.setWheel({ kind: 'menu', picked: null }) } },
    } }
  }
  #window(): Layer {
    const desk = this.#studio.desk!
    const slot = this.#slot()
    const key = this.#focus.element?.dataset['ability']
    const ability = key && desk.selected ? this.#studio.commander!.kitOf(desk.selected).find((a) => a.key === key) : undefined
    const filled = slot !== null && desk.selected ? desk.slots(desk.selected)[slot] : null
    const back = () => {
      desk.lay(null)
      if (this.#taken?.isConnected) this.#focus.mark(this.#taken)
      this.#taken = null
    }
    const deeds: Deeds = {
      ...nothing,
      dpad: { words: 'Choose' }, 'right-stick': { words: 'Scroll', quiet: true },
      a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } },
      b: { words: 'Close', run: () => void desk.close() },
      lb: { words: 'Page', run: () => desk.turn(-1) }, rb: { words: 'Page', run: () => desk.turn(1) },
      lt: { words: 'Hero', run: () => desk.next(-1) }, rt: { words: 'Hero', run: () => desk.next(1) },
    }
    // Tiles of items say themselves what a press does, and a card may offer a second thing.
    const deed = this.#focus.element?.dataset['deed']
    const second = document.querySelector<HTMLButtonElement>('.ui-window [data-ui-second]:not(:disabled)')
    if (deed !== undefined) deeds['a'] = { ...deeds['a']!, words: deed }
    if (second && deed !== undefined) deeds['y'] = { words: second.textContent ?? '', run: () => second.click() }
    if (desk.carried) {
      deeds['b'] = { words: 'Put back', run: back }
      deeds['a'] = slot === null ? { words: '' } : { words: 'Put here', run: () => { desk.lay(slot); if (this.#taken?.isConnected) this.#focus.mark(this.#taken); this.#taken = null } }
    } else if (filled) {
      deeds['a'] = { words: 'Take', run: () => desk.take(filled.shortcut, slot) }
      deeds['y'] = { words: 'Empty', run: () => desk.clear(slot!) }
      deeds['x'] = { words: 'Look it up', run: () => { desk.openAt(filled); this.#before.page = null } }
    } else if (ability) {
      deeds['a'] = { words: 'Take', run: () => {
        this.#taken = this.#focus.element
        desk.take(ability.shortcut)
        const free = desk.bar(desk.selected!).indexOf(null)
        this.#focus.mark(document.querySelector<HTMLElement>(`${BAR} [data-slot="${Math.max(0, free)}"]`))
      } }
      deeds['x'] = { words: 'Put on the bar', run: () => void desk.add(ability.shortcut) }
      if (desk.commander.actor === desk.selected) deeds['y'] = { words: 'Use now', run: () => { if (desk.useAbility(ability)) this.#leave() } }
    }
    return { name: 'window', deeds, stops: true }
  }
  /** Any other buttons on the screen. */
  #buttons(): Layer {
    const { asked } = PadFocus
    const deeds: Deeds = { ...nothing, x: { words: '' }, y: { words: '' }, lb: { words: '' }, rb: { words: '' }, dpad: { words: 'Choose' }, a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } } }
    if (asked instanceof HTMLDialogElement) deeds['b'] = { words: 'Close', run: () => asked.close() }
    else deeds['b'] = asked ? { words: '' } : { words: 'Back', run: () => this.#leave() }
    if (!asked) deeds['x'] = { words: '', run: () => this.#leave() }
    return { name: 'buttons', deeds }
  }
  #editing(): Layer {
    const { editor } = this.#studio
    const enter = { words: '', quiet: true, run: () => this.#enter('aside') }
    return { name: 'editing', deeds: {
      a: { words: 'Pick or place', run: () => {
        if (!this.#hit) return
        this.#dragging = editor.press(this.#hit, this.#hit.actor)
        if (!this.#dragging) editor.click(this.#hit)
      } },
      b: { words: 'Put away', run: () => (editor.tool.type === 'select' ? editor.select(null) : editor.use({ type: 'select' })) },
      x: { words: 'Panels', run: enter.run }, up: enter, down: enter, left: enter, right: enter,
      lb: { words: 'Turn', run: () => editor.turn(-15) }, rb: { words: 'Turn', run: () => editor.turn(15) },
      y: { words: '', hold: { words: this.#studio.walks(editor.scene) ? 'Play' : 'Fight', run: () => this.#studio.play() } },
    } }
  }

  // ---- the wheel ----

  #spin(kind: WheelKind, now: PadState): void {
    const desk = this.#studio.desk!
    const count = kind === 'party' ? desk.party.length : menuItems(this.#studio).length
    const picked = wheelIndex(now.left, count)
    if (picked !== null) desk.setWheel({ kind, picked })
    // Letting go chooses; without a choice nothing happens.
    if (now.released.has(kind === 'party' ? 'lt' : 'rt')) this.#choose()
  }
  #choose(): void {
    const desk = this.#studio.desk!
    const { wheel } = desk
    desk.setWheel(null)
    if (wheel?.picked == null) return
    if (wheel.kind === 'party') desk.select(desk.party[wheel.picked]!)
    else menuItems(this.#studio, this.#hit?.actor ?? null)[wheel.picked]?.run()
  }

  // ---- buttons on the screen ----

  #enter(...places: string[]): void {
    this.#drop()
    this.#runner.forget()
    if (this.#focus.enter(...places)) this.#studio.setPad({ hud: true })
  }
  #leave(): void {
    this.#focus.mark(null)
    this.#studio.setPad({ hud: false, slot: null, words: null })
  }
  #walk(now: PadState): void {
    this.#focus.keep(ENDING, BAR)
    if (now.nav) this.#focus.move(now.nav)
    const about = this.#focus.element?.dataset['ability'] ?? this.#focus.element?.dataset['about']
    if (about) this.#studio.desk?.choose(about)
  }

  // ---- the table ----

  #point(now: PadState, dt: number): void {
    const { commander, editor } = this.#studio
    const { camera } = this.#stage
    const roaming = this.#roaming
    if (roaming && this.#stick === 'move') return this.#lead(roaming, now)
    roaming?.steer(null)
    if (now.left.x || now.left.y) {
      this.#picked = null
      camera.loose = true
      // The camera went somewhere else meanwhile: go on from what is in the picture.
      const middle = this.#middle()
      if (Math.hypot(middle.x - this.#at.x, middle.y - this.#at.y) > camera.distance * 0.4) this.#at = middle
      const size = (this.#studio.session?.scene ?? editor.scene).size
      this.#at = glide(this.#at, now.left, camera.yaw, dt * camera.distance * GLIDE * (this.#hit?.actor ? 0.6 : 1), size)
      this.#pull()
    } else if (roaming) {
      const thing = drawn(this.#at, roaming.marks().map(({ point }) => ({ ...point!, reach: 0.8 })))
      if (thing) this.#settleOn({ x: thing.x, y: thing.y }, dt)
    } else if (commander) {
      const { encounter, creatures } = commander.session.snapshot.state
      const around = Object.keys(encounter?.positions ?? {}).filter((id) => creatures[id] && !creatures[id].dead).flatMap((id) => {
        const at = commander.middleOf(id)
        const corner = encounter!.positions[id]!
        return at ? [{ ...at, reach: at.x - corner.x + 0.3 }] : []
      })
      this.#settleOn(settle(this.#at, around, commander.aimsAtCorner()), dt)
    }
    if (roaming) return this.#aimAt(roaming)
    this.#pick()
  }
  /** The pointer between the fights. It stays on its floor, and goes up a stair with it. */
  #aimAt(tale: Tale): void {
    if (!tale.roaming) return
    const { ground } = tale.deps
    const place = ground.locate(this.#at.x, this.#at.y, this.#height)
    if (place) this.#height = ground.heightAt(place)
    this.#hit = this.#picked ?? tale.hitAt({ ...this.#at, height: this.#height })
    if (JSON.stringify(tale.hit) !== JSON.stringify(this.#hit)) this.#studio.point(this.#hit)
  }
  #changeStick(tale: Tale): void {
    this.#stick = this.#stick === 'move' ? 'pointer' : 'move'
    tale.steer(null)
    this.#home(tale)
  }
  /** The pointer and the camera go back to whoever walks in front. */
  #home(tale: Tale): void {
    this.#picked = null
    const at = tale.leader && tale.middleOf(tale.leader)
    if (!at) return
    this.#height = at.height ?? 0
    this.#at = { x: at.x, y: at.y }
    this.#stage.focus(tale.leader!)
  }
  /** While nobody fights, the stick walks. What is in front of the leader can be used. */
  #lead(tale: Tale, now: PadState): void {
    const { x, y } = now.left
    const strength = Math.hypot(x, y)
    if (strength > 0) {
      this.#picked = null
      const { yaw } = this.#stage.camera
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)]
      tale.steer([x * cos + y * sin, y * cos - x * sin])
      this.#stage.camera.loose = false
    } else tale.steer(null)
    if (!tale.roaming) return
    this.#hit = this.#picked ?? tale.ahead()
    const at = this.#hit?.point ?? (tale.leader && tale.middleOf(tale.leader))
    if (at) this.#at = { x: at.x, y: at.y }
    if (JSON.stringify(tale.hit) !== JSON.stringify(this.#hit)) this.#studio.point(this.#hit)
  }
  #settleOn(goal: Spot, dt: number): void {
    const f = 1 - Math.exp(-dt * 14)
    const near = Math.hypot(goal.x - this.#at.x, goal.y - this.#at.y) < 0.01
    this.#at = near ? goal : { x: this.#at.x + (goal.x - this.#at.x) * f, y: this.#at.y + (goal.y - this.#at.y) * f }
  }
  #pick(): void {
    const { table } = this.#studio
    const seen = [this.#at.x, this.#at.y, this.#studio.session?.snapshot.state, this.#studio.mode, table ? null : this.#stage.camera.camera.position.length()]
    if (this.#hit && seen.every((value, i) => value === this.#seen[i])) {
      if (table && table.hit !== this.#hit) table.point(this.#hit)
      return
    }
    this.#seen = seen
    if (table) this.#hit = table.hitAt(this.#at)
    else {
      const { x, y } = this.#stage.toScreen(this.#at)
      this.#hit = this.#stage.pick(x, y, true)
    }
    this.#studio.point(this.#hit)
  }
  #drop(): void {
    if (this.#dragging) this.#studio.editor.release()
    this.#dragging = false
  }
  #show(): void {
    const { hud } = this.#studio.pad
    // A creature that is pointed at has a ring of its own.
    this.#stage.setPointer(hud || this.#hit?.actor || (this.#roaming && !this.#hit) ? null : this.#hit?.point ?? this.#at)
    this.#stage.pointing = true
    this.#studio.setPad({ at: hud ? null : this.#stage.toScreen(this.#at) })
    // While the buttons are in hand, nothing is pointed at.
    if (hud && this.#studio.table?.hit) this.#studio.point(null)
  }
}
