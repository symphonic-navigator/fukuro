// Plays with a controller: the left stick walks or points, the right one turns and zooms, the buttons act. In a window the keyboard goes through the same tables.
// What a button does stands in the tables of deeds below, and the line at the bottom of the screen is made from them. A page of the book or a dialog adds
// buttons of its own with `data-ui-key` in its markup: docs/cookbook/add-a-controller-button.md.
import type { Hit, Stage } from '@fukuro/render'
import { type Deed, DeedRunner, hintsOf, isField, keyed, KeyPad, markPlace, PadFocus, PadReader, resolve, together, wheelIndex, type Control, type Deeds, type Layer, type PadState, type RawPad } from '@fukuro/ui'
import { goTo, openChapter, toggle, turnPage, type ChapterId } from '../game/book.ts'
import { isBehind, WHEEL_SIZE, type WheelKind } from '../game/desk.ts'
import { pickWheel } from '../game/menu.ts'
import type { Studio } from '../studio.ts'
import type { Atlas } from '../story/atlas.ts'
import type { Counter } from '../story/goods.ts'
import { useWords, type Tale } from '../story/tale.ts'
import { drawn, follow, glide, neighbour, settle, type Spot } from './steer.ts'

const TURN = 2.4
const ZOOM = 1.5
/** Share of the distance of the camera that the pointer covers per second. */
const GLIDE = 0.42
/** After something popped up, a press meant for something else does not count. */
const STARTLED = 0.3
/** How long a trigger is held until its wheel opens. */
const WHEEL = 0.22
/** How long X is held until it marks a row, and A until it asks how many. */
const LONGER = 0.28
/** How often the right stick goes on to the next kind while it is held. */
const AGAIN = 0.42
/** A wheel that was only tapped open stays, so that nobody has to hold it. */
const TAPPED = 0.3
const BAR = '[data-pad=bar]'
/** The first row of skills: the light begins there, not in the small one above it. */
const ROW = `${BAR} .g-belt:not([data-small])`
const WINDOW = '[data-ui-window]'
const ENDING = '[data-pad=ending]'
const WAYS = ['up', 'down', 'left', 'right'] as const
/** What opens a wheel also closes it, by letting go. */
const HOLDS = { party: 'lt', orders: 'lt', menu: 'rt', skills: 'x' } as const satisfies Record<WheelKind, Control>
const nothing = Object.fromEntries(WAYS.map((way) => [way, { words: '', quiet: true }])) as Deeds

export class Pilot {
  #studio: Studio
  #stage: Stage
  #reader = new PadReader()
  /** What is typed while a window is open. Table.tsx hands the keys over. */
  readonly keys = new KeyPad()
  #byKeys = false
  /** How long the wheel has been open. */
  #spun = 0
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
  /** X is held: what the light passes is marked, or unmarked. */
  #sweep: boolean | null = null
  /** Until the right stick turns something again. */
  #turned = 0
  #before = { turn: '', armed: 'null', page: null as string | null, popped: null as Element | null, mode: '', carried: false }

  constructor(studio: Studio, stage: Stage) {
    this.#studio = studio
    this.#stage = stage
    this.#at = this.#middle()
    // A press on the line of hints does what the button would do.
    studio.press = (control, hold) => {
      const deed = resolve(this.#layers())[control]
      this.#calm = 0
      if (hold) deed?.hold?.run()
      else deed?.run?.()
    }
  }
  /** Something lies above the table, and the keys are for that. */
  get opens(): boolean { return Boolean(this.#studio.desk?.wheel) || PadFocus.asked !== null || document.querySelector(`${WINDOW}, ${ENDING}`) !== null }
  /** A key was pressed. Says whether it is meant for what is open. */
  type(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'repeat' | 'target'>): boolean {
    const taken = this.opens && this.keys.press(event, isField(event.target as Element | null))
    this.#byKeys ||= taken
    return taken
  }
  /** Opens a wheel that stays as long as the key is held. */
  wheel(kind: WheelKind, key: string): void {
    this.keys.hold(key, HOLDS[kind])
    this.#studio.desk?.setWheel({ kind, picked: null })
  }
  step(pads: readonly (RawPad | null)[], dt: number): void {
    const [own, typed] = [this.#reader.read(pads, dt), this.keys.read(dt)]
    const { pad } = this.#studio
    const now = together(own, typed)
    if (own.used) this.#byKeys = false
    const byKeys = this.#byKeys && this.opens
    let fresh = false
    if (own.used || (byKeys && !pad.active)) {
      if (!pad.active) this.#before.turn = ''
      fresh = !pad.active && byKeys
      this.#studio.setPad({ active: true, keys: byKeys, type: own.used ? own.type : pad.type })
    } else if (pad.keys && !byKeys) this.#studio.setPad({ active: false, keys: false })
    const wheel = this.#studio.desk?.wheel
    this.#spun = wheel ? this.#spun + dt : 0
    if (!this.#studio.pad.active) {
      if (wheel) this.#spin(wheel.kind, now)
      return this.#rest()
    }
    this.#calm = Math.max(0, this.#calm - dt)
    this.#notice()
    // The first Enter only shows where one is, unless there is just one thing to do. Keys that stand in the line below mean what they say at once.
    if (fresh) this.#calm = now.pressed.has('a') && !this.#oneWay ? STARTLED : 0
    if (wheel) this.#spin(wheel.kind, now)
    else {
      const { tale } = this.#studio
      if (tale?.map && !PadFocus.asked) {
        this.#chart(tale.map, now, dt)
        tale.steer(null)
      } else {
        this.#look(now, dt)
        if (this.#studio.pad.hud) this.#walk(fresh ? { ...now, nav: null } : now)
        else this.#point(now, dt)
      }
    }
    const deeds = resolve(this.#layers())
    this.#runner.step(deeds, now, dt)
    if (now.released.has('a')) this.#drop()
    this.#show()
    // After a press other things may be possible already.
    this.#studio.setPad({ hints: hintsOf(resolve(this.#layers())), holding: this.#runner.holding === 'y' ? 'y' : null, slot: this.#studio.pad.hud ? this.#slot() : null, words: this.#studio.pad.hud && this.#slot() === null ? this.#focus.words : null })
  }
  /** In a conversation: something to skip, to read on, or a single answer. After a night or a fight: a single button. */
  get #oneWay(): boolean {
    const tale = this.#studio.tale
    return Boolean(tale?.talk && (tale.busy || tale.readOn || tale.talk.view.options.length === 1)) || document.querySelectorAll(`${ENDING} button`).length === 1
  }
  /** Somebody took the mouse. */
  #rest(): void {
    this.#idle = PadFocus.asked
    this.#roaming?.steer(null)
    // Whoever has the mouse can press the hints of a window too.
    this.#studio.setPad({ hints: this.opens ? hintsOf(resolve(this.#layers())) : [] })
    if (!this.#stage.pointing) return
    this.#before.popped = null
    this.#before.page = null
    this.#stage.pointing = false
    this.#stage.setPointer(null)
    this.#focus.mark(null)
    this.#studio.setPad({ hud: false, slot: null, words: null, at: null, holding: null })
    this.#drop()
    this.#runner.forget()
  }
  #middle(): Spot { return { x: this.#stage.camera.target.x, y: this.#stage.camera.target.z } }

  #look({ right }: PadState, dt: number): void {
    const { camera } = this.#stage
    if (this.#studio.making && PadFocus.asked?.matches('[data-page=hero]')) {
      if (right.x) this.#studio.turnHero(right.x * TURN * dt)
      if (right.y) camera.zoom(Math.exp(right.y * ZOOM * dt))
      return
    }
    this.#turned = Math.max(0, right.x === 0 ? 0 : this.#turned - dt)
    if (!right.x && !right.y) return
    const asked = PadFocus.asked
    const kinds = asked ? null : document.querySelector(`${WINDOW} [data-ui-stick]`)
    if (kinds && Math.abs(right.x) > Math.max(0.6, Math.abs(right.y))) {
      if (this.#turned === 0) (this.#turned = AGAIN, kinds.dispatchEvent(new CustomEvent('ui-turn', { detail: right.x < 0 ? -1 : 1 })))
      return
    }
    const area = (asked?.dataset['story'] ? asked.closest('[role=region]') : asked) ?? document.querySelector(WINDOW) ?? this.#focus.element?.closest('aside')
    if (area) return void this.#scroller(area)?.scrollBy(0, right.y * dt * 900)
    if (right.x) camera.rotate(right.x * TURN * dt, 0)
    if (!right.y) return
    camera.zoom(Math.exp(right.y * ZOOM * dt))
    // Coming closer means closer to what is pointed at.
    this.#pull()
  }
  /** The light scrolls the list it is in by itself. So the stick is for what stands beside it, if there is more to read. */
  #scroller(area: Element): Element | null {
    const long = [area, ...area.querySelectorAll('*')].filter((it) => it.scrollHeight > it.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(it).overflowY))
    return long.find((it) => it.matches('[data-ui-scroll]')) ?? long.find((it) => !it.contains(this.#focus.element)) ?? long[0] ?? null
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
    const armed = JSON.stringify(roaming ? roaming.deed ? [roaming.deed.who, roaming.deed.ability.key, roaming.deed.chosen.length] : roaming.armed || null : commander?.armed ?? null)
    if (armed !== before.armed) {
      before.armed = armed
      if (armed !== 'null' && this.#inBar()) this.#leave()
      if (!roaming) this.#aim()
      else if (roaming.deed) this.#choose(roaming.targets()[0] ?? null)
    }
    if (popped !== before.popped) {
      before.popped = popped
      this.#calm = popped && popped === this.#idle ? 0 : STARTLED
      this.#idle = null
      if (popped) this.#enter('[data-first]', ENDING)
      else if (!openChapter(this.#studio) && !tale?.goods) this.#leave()
    }
    const chapter = openChapter(this.#studio)
    const page = tale?.goods ? 'goods' : chapter ? `${chapter}${isBehind(desk?.page) ? ` ${desk!.page}` : ''} ${desk?.selected}` : null
    if (page !== before.page && (page === null || document.querySelector(WINDOW))) {
      const opened = before.page === null || before.page.split(' ')[0] !== page?.split(' ')[0]
      before.page = page
      // The map has a pointer of its own.
      if (page === null || chapter === 'map') { if (!popped) this.#leave() }
      else if (!popped && (opened || !this.#focus.element?.isConnected)) this.#enter('[data-ui-start]', '.g-page', WINDOW)
    }
    // What was taken wants a place, and afterwards one goes on where one was.
    const carried = Boolean(desk?.carried)
    if (carried !== before.carried) {
      before.carried = carried
      if (chapter === 'skills') this.#enter('[data-ui-start]')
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
  /** On the road the light goes to somebody a deed is meant for. */
  #choose(id: string | null): void {
    const point = id && this.#roaming?.middleOf(id)
    if (!point) return
    this.#picked = { actor: id, point, square: null, thing: null }
    this.#height = point.height ?? 0
    this.#jump(point)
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
    if (menu.showing) {
      const page = this.#buttons()
      return [{ name: 'menu', stops: true, deeds: { ...page.deeds, ...(PadFocus.asked ? {} : { a: { words: 'Go on', run: () => { if (this.#calm === 0) menu.back() } } }), start: page.deeds.start ?? { ...start, words: 'Play' }, b: { words: PadFocus.asked?.dataset['uiRoot'] !== undefined ? '' : 'Back', run: () => menu.back() } } }]
    }
    return [...this.#play(), { name: 'around', deeds: { start } }]
  }
  #play(): Layer[] {
    const { desk, commander } = this.#studio
    const common: Layer = { name: 'everywhere', deeds: {
      start: { words: 'Top', quiet: true, run: () => this.#enter('header') },
      back: { words: 'Help', quiet: true, run: () => document.querySelector<HTMLElement>('[data-pad=help]')?.click() },
    } }
    if (desk?.wheel) return [{ name: 'wheel', stops: true, deeds: { 'left-stick': { words: 'Choose' }, a: { words: 'Take it', run: () => pickWheel(this.#studio, desk.wheel?.picked ?? null) }, b: { words: 'Never mind', run: () => desk.setWheel(null) } } }]
    if (!commander || !desk) return this.#studio.pad.hud || PadFocus.asked ? [common, this.#editing(), this.#buttons()] : [common, this.#editing()]
    const roaming = this.#roaming
    if (roaming?.showing) return [{ name: 'sequence', stops: true, deeds: { ...nothing, a: { words: 'Skip', run: () => { if (this.#calm === 0) roaming.skip() } }, b: { words: 'Skip', quiet: true, run: () => roaming.skip() } } }]
    const table = [common, roaming ? this.#roam(roaming) : this.#table()]
    if (roaming?.night) return [...table, { name: 'night', stops: true, deeds: { ...nothing, 'left-stick': { words: '', quiet: true }, a: { words: 'Get up', run: () => { if (this.#calm === 0) void roaming.wake() } }, b: { words: '', run: () => void roaming.wake() } } }]
    const { asked } = PadFocus
    if (asked?.dataset['story'] && roaming) return [...table, this.#talk(roaming)]
    if (asked) return [...table, { ...this.#buttons(), stops: true }]
    const { tale } = this.#studio
    if (tale?.goods) return [...table, this.#goods(tale.goods)]
    const chapter = openChapter(this.#studio)
    if (chapter === 'map') return [...table, this.#mapped(tale!, tale!.map!)]
    if (chapter) return [...table, this.#page(chapter)]
    if (!this.#studio.pad.hud) return table
    return this.#inBar() ? [...table, this.#bar()] : [...table, this.#buttons()]
  }
  /** Between the fights: walk, talk, open. */
  #roam(tale: Tale): Layer {
    const desk = this.#studio.desk!
    const enter = { words: '', quiet: true, run: () => this.#enter(ROW, BAR, '.g-party') }
    const { deed } = tale
    const wheel = (kind: WheelKind) => () => desk.setWheel({ kind, picked: null })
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
    // Whoever points or counts rounds reads more in the line. What is on a wheel as well makes room.
    const full = this.#stick === 'pointer' || tale.inRounds
    const use = aim?.do === 'use' && aim.uses.length > 0 ? useWords(aim.object, aim.uses[0]!) : 'Look at it'
    return { name: 'roaming', deeds: {
      back: { words: 'Map', quiet: full, run: () => { goTo(this.#studio, 'map') } },
      'left-stick': { words: this.#stick === 'move' ? 'Walk' : 'Point', quiet: true },
      a: { words: !this.#hit || !aim || aim.do === 'nothing' ? '' : aim.do === 'aid' ? deed!.ability.name : tale.armed || aim.do === 'attack' ? 'Attack' : aim.do === 'talk' ? 'Talk' : aim.do === 'use' ? use : aim.do === 'search' ? 'Search' : aim.do === 'company' ? 'Rest, or choose' : aim.do === 'open' ? 'Have a look' : 'Go there', run: () => { if (this.#calm === 0 && this.#hit) { const hit = this.#hit; this.#picked = null; void tale.click(hit) } } },
      b: { words: tale.armed || deed || this.#picked ? 'Never mind' : '', run: () => { tale.cancel(); if (!tale.deed) this.#home(tale) } },
      x: { words: tale.armed || deed ? '' : 'Attack', run: () => tale.arm(), hold: { words: 'Skills', after: WHEEL, run: wheel('skills') } },
      left: { words: '', quiet: true, run: () => this.#changeStick(tale) }, up: enter, right: enter, down: { words: tale.sneaking ? 'Walk upright' : 'Sneak', quiet: full, run: () => tale.sneak() },
      y: deed && deed.chosen.length > 0 ? { words: 'Do it', run: () => tale.confirm() } : tale.inRounds ? { words: 'End round', run: () => tale.endRound() } : tale.busy || tale.walking ? { words: 'Skip', run: () => tale.skip() } : { words: tale.canTakeAll(this.#hit) ? 'Take all' : '', run: () => { const hit = this.#hit; this.#picked = null; void tale.takeAll(hit) } },
      lb: next(-1), rb: next(1),
      lt: { words: desk.party.length > 1 ? 'Other hero' : '', run: () => desk.next(-1), hold: { words: 'Orders', after: WHEEL, run: wheel('orders') } },
      rt: { words: desk.party.length > 1 ? 'Other hero' : '', run: () => desk.next(1), hold: { words: 'Menu', after: WHEEL, run: wheel('menu') } },
      ls: { words: this.#stick === 'move' ? 'Pointer' : 'Move', quiet: this.#stick === 'move', run: () => this.#changeStick(tale) },
      rs: { words: 'Back to the party', quiet: true, run: () => this.#home(tale) },
    } }
  }
  /** The map has a pointer of its own. The shoulder buttons turn the page, as everywhere in the book. */
  #mapped(tale: Tale, map: Atlas): Layer {
    const { chosen, floor, map: { floors } } = map
    const quest = chosen?.quest ?? null
    const close = () => void goTo(this.#studio, null)
    const climb = (by: 1 | -1) => ({ words: '', quiet: true, run: () => map.climb(by) })
    return { name: 'map', stops: true, deeds: {
      ...nothing, 'left-stick': { words: 'Point' }, 'right-stick': { words: 'Closer' }, dpad: { words: floors.length > 1 ? 'Places, floors' : '' },
      ...this.#leaves(), lt: { words: 'Places', run: () => map.step(-1) }, rt: { words: 'Places', run: () => map.step(1) },
      left: { words: '', quiet: true, run: () => map.step(-1) }, right: { words: '', quiet: true, run: () => map.step(1) }, up: floors[floor + 1] ? climb(1) : { words: '', quiet: true }, down: floor > 0 ? climb(-1) : { words: '', quiet: true },
      a: { words: chosen || map.place ? 'Walk there' : '', run: () => { if (this.#calm === 0) void tale.goOnMap() } },
      y: { words: quest === null ? '' : tale.following?.quest === quest ? 'No arrow' : 'Show the way', run: () => tale.followMark() },
      b: { words: 'Close', run: close }, back: { words: 'Close', quiet: true, run: close },
    } }
  }
  /** Left and right through the book. */
  #leaves(): Deeds { return { lb: { words: 'Page', run: () => turnPage(this.#studio, -1) }, rb: { words: 'Page', run: () => turnPage(this.#studio, 1) } } }
  /** What the markup of the open window wants for buttons of its own, and what the marked thing says about itself. */
  #own(area: ParentNode | null): Deeds {
    const deeds: Deeds = {}
    for (const { control, words, press } of keyed(area)) deeds[control] = { words, run: () => { if (this.#calm === 0) press() } }
    const deed = this.#focus.element?.dataset['deed']
    if (deed !== undefined) deeds['a'] = { words: deed, run: () => { if (this.#calm === 0) this.#focus.press() } }
    Object.assign(deeds, this.#several(deeds['a']))
    if (this.#focus.element?.matches('[data-ui-turn], select, input[type=range]')) deeds['dpad'] = { words: 'Choose, change' }
    return deeds
  }
  /** What lies in a list and can go together: X marks it, X held marks a row, A held asks how many. */
  #several(press: Deed | undefined): Deeds {
    const { element: on } = this.#focus
    const deeds: Deeds = {}
    const { uiMark: marked, uiMarkWords: words, uiMany: many } = on?.dataset ?? {}
    if (marked !== undefined) deeds['x'] = { words: words ?? (marked === 'true' ? 'Unmark' : 'Mark'), run: () => { if (this.#calm === 0) markPlace(on) }, hold: { words: 'Mark a row', keys: '⇧ + ← ↑ ↓ →', after: LONGER, run: () => { this.#sweep = marked !== 'true'; markPlace(on, this.#sweep) } } }
    if (many !== undefined && press) deeds['a'] = { ...press, hold: { words: 'How many', keys: 'N', after: LONGER, run: () => on!.dispatchEvent(new CustomEvent('ui-many')) } }
    return deeds
  }
  /** A page of the book. */
  #page(chapter: ChapterId): Layer {
    const desk = this.#studio.desk!
    const people = chapter === 'hero' || chapter === 'gear' || chapter === 'skills'
    const close = () => void goTo(this.#studio, null)
    const deeds: Deeds = {
      ...nothing, 'left-stick': { words: '', quiet: true }, 'right-stick': { words: 'Scroll', quiet: true }, dpad: { words: 'Choose' },
      a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } }, x: { words: '' }, y: { words: '' }, ls: { words: '' }, rs: { words: '' },
      ...this.#leaves(), ...(people && desk.party.length > 1 ? { lt: { words: 'Hero', run: () => desk.next(-1) }, rt: { words: 'Hero', run: () => desk.next(1) } } : { lt: { words: '' }, rt: { words: '' } }),
      back: { words: 'Map', quiet: true, run: () => void toggle(this.#studio, 'map') }, b: { words: 'Close', run: close },
      ...this.#own(document.querySelector(WINDOW)),
    }
    if (desk.carried) deeds['b'] = { words: 'Put back', run: () => void desk.lay(null) }
    else if (chapter === 'gear' && desk.pack.picks.length > 0) deeds['b'] = { words: 'Drop the marks', run: () => desk.setPack({ picks: [] }) }
    else if (isBehind(desk.page)) deeds['b'] = { words: 'Back', run: () => desk.open('hero') }
    return { name: chapter, deeds, stops: true }
  }
  /** The bag, and what lies beside it. What Y, the right stick and View do stands in the markup. */
  #goods(goods: Counter): Layer {
    const desk = this.#studio.desk!
    const cross = (to: 'there' | 'bag') => ({ words: 'Other side', run: () => {
      goods.face(to)
      // A small screen shows only one side: it has to be drawn first.
      requestAnimationFrame(() => { if (this.#studio.pad.active) this.#enter(`[data-ui-group=${to}] .goods-list`, `[data-ui-group=${to}]`) })
    } })
    const hero = (way: 1 | -1) => ({ words: desk.party.length > 1 ? 'Hero' : '', quiet: true, run: () => desk.next(way) })
    return { name: 'goods', stops: true, deeds: {
      ...nothing, 'left-stick': { words: '', quiet: true }, 'right-stick': { words: 'Kind', quiet: true }, dpad: { words: 'Choose' }, a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } }, x: { words: '' }, y: { words: '' },
      b: { words: goods.marks.ids.length > 0 ? 'Drop the marks' : goods.trades ? 'Leave' : 'Close', run: () => goods.leave() },
      lb: cross('there'), rb: cross('bag'), lt: hero(-1), rt: hero(1), ls: { words: '' }, rs: { words: '' }, back: { words: '' }, ...this.#own(document.querySelector(WINDOW)),
    } }
  }
  /** Answers in a conversation. */
  #talk(tale: Tale): Layer {
    return { name: 'talk', stops: true, deeds: {
      ...nothing, dpad: { words: 'Choose' },
      'left-stick': { words: '', quiet: true }, 'right-stick': { words: 'Read back', quiet: !tale.readOn && tale.lines.length < 4 },
      a: tale.busy ? { words: 'Skip', run: () => tale.skip() } : tale.readOn ? { words: 'Read on', run: () => { if (this.#calm === 0) tale.readOn?.() } } : { words: 'Say it', run: () => { if (this.#calm === 0) this.#focus.press() } },
      b: { words: tale.asking ? '' : 'Walk away', run: () => void tale.leave() },
    } }
  }
  #table(): Layer {
    const { desk, commander } = this.#studio
    const { actor, armed, chosen, session } = commander!
    const enter = { words: '', quiet: true, run: () => this.#enter(ENDING, ROW, BAR, 'aside') }
    const wheel = (kind: WheelKind) => () => desk!.setWheel({ kind, picked: null })
    const name = this.#hit?.actor ? session.snapshot.shown.creatures[this.#hit.actor]?.name : null
    const panels: Deeds = {
      lt: { words: desk!.party.length > 1 ? 'Other hero' : '', quiet: true, run: () => desk!.next(-1), hold: { words: '', after: WHEEL, run: wheel('party') } },
      rt: { words: name ? 'Look closer' : '', run: () => this.#studio.toggleDetails(this.#hit?.actor ?? null), hold: { words: 'Menu', after: WHEEL, run: wheel('menu') } },
      x: { words: '', run: wheel('skills'), hold: { words: 'Skills', after: WHEEL, run: wheel('skills') } }, up: enter, down: enter, left: enter, right: enter,
      back: { words: 'Combat log', quiet: true, run: () => this.#studio.showSide(this.#studio.side === 'log' ? null : 'log') },
      ls: { words: 'Back to the acting one', quiet: true, run: () => { if (actor) (this.#at = commander!.middleOf(actor) ?? this.#at, this.#stage.camera.look(this.#at.x, this.#at.y)) } },
    }
    if (!actor) return { name: 'watching', deeds: { ...panels, y: { words: session.snapshot.busy ? 'Skip' : '', run: () => session.skip() } } }
    const target = (way: 1 | -1) => ({ words: '', quiet: true, run: () => {
      const next = neighbour(commander!.targets(), commander!.hitAt(this.#at).actor, way)
      const at = next && commander!.middleOf(next)
      if (at) this.#jump(at)
    } })
    const end = { words: 'End turn', run: () => commander!.order({ type: 'end-turn', actor }) }
    const ready = desk!.ready !== null && !armed && desk!.selected ? desk!.slots(desk!.selected)[desk!.ready] : null
    const skill = (way: 1 | -1) => ({ words: 'Skill', run: () => desk!.turnSkill(way) })
    return { name: 'table', deeds: {
      ...panels, dpad: { words: 'Next target', quiet: true },
      a: { words: ready ? ready.name : armed ? 'There' : 'Go or strike', run: () => {
        if (this.#calm > 0) return
        if (ready) return void desk!.use(desk!.ready!)
        if (this.#hit?.actor) this.#studio.inspect(this.#hit.actor)
        commander!.click(this.#hit)
      } },
      b: { words: armed || ready || session.score.open ? 'Never mind' : '', run: () => void (desk!.unready() || commander!.cancel() || session.score.undo()) },
      y: session.score.open
        ? { words: chosen.length > 0 ? 'Do it' : 'Play', run: () => { if (chosen.length > 0) commander!.confirm(); else void session.score.play() } }
        : { words: chosen.length > 0 ? 'Do it' : '', run: () => { if (chosen.length > 0) commander!.confirm() }, hold: end },
      lb: skill(-1), rb: skill(1), left: target(-1), right: target(1),
      rs: { words: '5-foot step', quiet: true, run: () => commander!.arm({ kind: 'step' }) },
    } }
  }
  #slot(): number | null {
    const slot = this.#focus.element?.dataset['slot']
    return slot === undefined ? null : Number(slot)
  }
  #inBar(): boolean { return this.#studio.pad.hud && this.#focus.element?.closest(BAR) != null }
  /** What stands below the table: the skills, and on the road the orders for the party. */
  #bar(): Layer {
    const desk = this.#studio.desk!
    const slot = this.#slot()
    const about = slot !== null && desk.selected ? desk.slots(desk.selected)[slot] : null
    const many = desk.party.length > 1
    const wheel = (kind: WheelKind) => () => desk.setWheel({ kind, picked: null })
    return { name: 'bar', deeds: {
      ...nothing,
      'left-stick': { words: '', quiet: true }, dpad: { words: 'Choose' },
      a: { words: slot === null ? 'Press' : about ? 'Use' : '', run: () => {
        if (this.#calm > 0) return
        if (slot === null) this.#focus.press()
        else if (desk.use(slot)) this.#leave()
      } },
      b: { words: 'Back', run: () => this.#leave() },
      x: { words: about ? 'Look it up' : '', run: () => { if (about) desk.openAt(about) } },
      lb: { words: '', run: () => {} }, rb: { words: '', run: () => {} },
      lt: { words: many ? 'Other hero' : '', run: () => desk.next(-1), hold: this.#roaming ? { words: 'Orders', after: WHEEL, run: wheel('orders') } : { words: 'Heroes', after: WHEEL, run: wheel('party') } },
      rt: { words: many ? 'Other hero' : '', run: () => desk.next(1), hold: { words: 'Menu', after: WHEEL, run: wheel('menu') } },
    } }
  }
  /** Any other buttons on the screen: a question, a dialog, a page of the menus. Tabs are turned with the shoulder buttons. */
  #buttons(): Layer {
    const { asked } = PadFocus
    const deeds: Deeds = { ...nothing, x: { words: '' }, y: { words: '' }, lb: { words: '' }, rb: { words: '' }, dpad: { words: 'Choose' }, a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } } }
    if (asked) {
      const tabs = [...asked.querySelectorAll<HTMLElement>('[role=tab]')].filter((it) => it.checkVisibility())
      const turn = (way: 1 | -1) => ({ words: 'Page', run: () => {
        const now = tabs.findIndex((it) => it.ariaSelected === 'true')
        tabs[(now + way + tabs.length) % tabs.length]!.click()
        // The new page is drawn first, then the light goes there.
        requestAnimationFrame(() => { if (this.#studio.pad.active) this.#enter('[data-first]', '[role=tabpanel]') })
      } })
      if (tabs.length > 1) Object.assign(deeds, { lb: turn(-1), rb: turn(1) })
      Object.assign(deeds, asked.matches('[data-page=hero]') ? { 'right-stick': { words: 'Turn, closer' } } : this.#scroller(asked) ? { 'right-stick': { words: 'Scroll', quiet: true } } : {}, { b: { words: asked instanceof HTMLDialogElement ? 'Close' : '', run: () => { if (asked instanceof HTMLDialogElement) asked.close() } } }, this.#own(asked))
      return { name: 'buttons', deeds }
    }
    return { name: 'buttons', deeds: { ...deeds, b: { words: 'Back', run: () => this.#leave() }, x: { words: '', run: () => this.#leave() }, ...this.#own(null) } }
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
    const picked = wheelIndex(now.left, kind === 'party' ? desk.party.length : WHEEL_SIZE)
    if (picked !== null) desk.setWheel({ kind, picked })
    if (!now.released.has(HOLDS[kind])) return
    // Letting go chooses. Without a choice it closes, unless somebody only tapped it to look at it.
    const chosen = desk.wheel?.picked ?? null
    if (chosen !== null || this.#spun > TAPPED || (kind !== 'skills' && !this.#byKeys)) pickWheel(this.#studio, chosen)
  }

  // ---- buttons on the screen ----

  #enter(...places: string[]): void {
    this.#drop()
    this.#runner.forget()
    // Whoever is writing goes on writing.
    const field = document.activeElement
    if (this.#byKeys && isField(field) && !field!.closest('[data-ui-skip]') && (PadFocus.asked ?? document).contains(field)) this.#focus.mark(field as HTMLElement)
    else if (!this.#focus.enter(...places)) return
    this.#studio.setPad({ hud: true })
    this.#write()
  }
  #leave(): void {
    this.#focus.mark(null)
    this.#studio.setPad({ hud: false, slot: null, words: null })
  }
  #walk(now: PadState): void {
    this.#focus.keep('[data-first]', '[data-ui-start]', ENDING, BAR)
    if (!now.held.has('x')) this.#sweep = null
    if (now.nav) {
      const { element: from } = this.#focus
      const mark = this.#sweep ?? (this.#byKeys && this.keys.shift ? true : null)
      if (mark !== null) markPlace(from, mark)
      this.#focus.move(now.nav)
      const { element: to } = this.#focus
      if (mark !== null && to !== from && to?.closest('[data-ui-group]') === from?.closest('[data-ui-group]')) markPlace(to, mark)
    }
    this.#write()
    const about = this.#focus.element?.dataset['ability'] ?? this.#focus.element?.dataset['about']
    if (about) this.#studio.desk?.choose(about)
  }
  /** With the keyboard one writes in a field as soon as the light is on it, and no longer when it is gone. */
  #write(): void {
    const [on, field] = [this.#focus.element, document.activeElement]
    if (isField(field) && field !== on) (field as HTMLElement).blur()
    if (this.#byKeys && isField(on) && field !== on) on!.focus({ preventScroll: true })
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
