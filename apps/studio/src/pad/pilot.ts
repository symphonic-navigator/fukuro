// Plays with a controller: the left stick walks or points, the right one turns and zooms, the buttons act. In a window the keyboard goes through the same tables.
// What a button does stands in the tables of deeds below, and the line at the bottom of the screen is made from them. A page of the book or a dialog adds
// buttons of its own with `data-ui-key` in its markup: docs/cookbook/add-a-controller-button.md.
import type { Board, Commander } from '../game/commander.ts'
import { isGroup, opens, PLACES } from '@fukuro/crpg'
import type { Hit, Stage } from '@fukuro/render'
import { WAYS_IN_ROW } from '../story/meeting.ts'
import { type Deed, DeedRunner, hintsOf, isField, keyed, KeyPad, markPlace, nearest, PadFocus, PadReader, resolve, together, wheelIndex, type Control, type Deeds, type Direction, type Layer, type PadState, type RawPad, WordWalk } from '@fukuro/ui'
import { behind, goBack, goTo, isJoined, nameOf, openChapter, screenOf, toggle, turnPage, type ChapterId } from '../game/book.ts'
import { isBehind, STRIP, WHEEL_SIZE, type WheelKind } from '../game/desk.ts'
import { nameOfPlace, placeNamed } from '../game/carry.ts'
import { heroPlaces, pickWheel } from '../game/menu.ts'
import { aloneItem } from '../game/orders.ts'
import { openLevel, whoChooses, whoRises } from '../game/rises.ts'
import { hasSets, nextFilledSet, setsNow } from '../game/sets.ts'
import type { Studio } from '../studio.ts'
import type { Atlas } from '../story/atlas.ts'
import type { Counter } from '../story/goods.ts'
import type { Replay } from '../game/replay.ts'
import { useWords, type Tale } from '../story/tale.ts'
import { inTheWay } from '../gui/screen.ts'
import { AWAY, LOOK_BACK, GOT_IT } from './view.ts'
import { carries, drawn, follow, glide, neighbour, reads, settle, towards, type Spot } from './steer.ts'

const TURN = 2.4
const ZOOM = 1.5
/** Share of the distance of the camera that the pointer covers per second. */
const GLIDE = 0.42
/** After something popped up, a press meant for something else does not count. */
const STARTLED = 0.3
/** For so long after a fight a press that changes what the left stick does was still meant for the fight, in seconds. */
const AFTER_FIGHT = 0.6
/** How long a trigger is held until its wheel opens. */
const WHEEL = 0.22
/** How long X is held until it marks a row, and A until it asks how many. */
const LONGER = 0.28
/** How often the right stick goes on to the next kind while it is held. */
const AGAIN = 0.42
/** How long the stick pushes on at the edge of the map until the light goes over to the quests. */
const OVER = 0.3
/** A wheel that was only tapped open stays, so that nobody has to hold it. */
const TAPPED = 0.3
/** The middle of a wheel is no choice. Only a stick that springs back so shortly before the trigger is let go still means where it was. */
const SPRUNG = 0.12
/** How long X is held until it does the last thing again. */
const ONCE_MORE = 0.32
const BAR = '[data-pad=bar]'
/** The weapon sets beside the bar. */
const SETS = '.g-bar-sets'
/** Whom these are for has to be a creature: the pointer rests on nothing else. */
const AT_SOMEBODY = ['trip', 'disarm', 'charge', 'bull-rush', 'delay']
const WINDOW = '[data-ui-window]'
const SHEET = '[data-pad=score]'
const LOG = '.g-log'
const CLOSE_LOG = 'Close the log'
/** How long the left stick is held down until there are no more hints. Nobody shall do that by accident while walking. */
const ENOUGH = 0.8
/** How long the stick goes on pushing at the edge of the scene until it leads onto the sheet. */
const CLIMB = 0.25
const ENDING = '[data-pad=ending]'
const WAYS = ['up', 'down', 'left', 'right'] as const
/** What opens a wheel also closes it, by letting go. */
const HOLDS = { menu: 'lt', orders: 'rt', formation: 'rt', party: 'rt', sets: 'b' } as const satisfies Record<WheelKind, Control>
/** Whatever can be aimed: in a fight, or a spell on the road. */
type Aiming = Commander<Board>
/** The question shows plainly what the first press does, so it counts at once. */
const sure = () => PadFocus.asked?.dataset['uiSure'] !== undefined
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
  /** How long ago the stick was still on something in the wheel. Null: it has not chosen, but perhaps the mouse or a key. */
  #left: number | null = null
  /** A key opened the wheel. Tapped, it stays open; a trigger that is let go closes it. */
  #wheelKey = false
  #focus = new PadFocus()
  /** Reads the words of the rules, one after the other. */
  #words = new WordWalk()
  #runner = new DeedRunner()
  #at: Spot
  /** The story, while nobody fights in it. */
  get #roaming() { const { tale } = this.#studio; return tale && !tale.fighting ? tale : null }
  #hit: Hit | null = null
  /** Something farther away that was picked with the shoulder buttons. */
  #picked: Hit | null = null
  /** Something asks for whom it is, and nobody has been chosen yet: A means everybody, until a stick or a trigger goes to somebody. */
  #everybody = false
  #seen: unknown[] = []
  #calm = 0
  /** What was open before the controller was picked up. Whoever presses then has seen it already. */
  #idle: Element | null = null
  #fought = false
  /** Seconds on the road after a fight, until the stick can be changed over. */
  #handed = 0
  /** Between the fights the left stick walks, or moves the pointer. Pressing it changes over. After every fight it walks. */
  #stick: 'move' | 'pointer' = 'move'
  /** How high the ground below the pointer is: on a bridge or below it. */
  #height = 0
  /** Where the pointer is, and on which floor. */
  get #spot(): Spot { return { x: this.#at.x, y: this.#at.y, height: this.#height } }
  #dragging = false
  /** The place of the bar one was at last, for coming back from the book. */
  #slot = 0
  /** X is held: what the light passes is marked, or unmarked. */
  #sweep: boolean | null = null
  /** How long the stick has pushed on at the left edge of the map. A new push there counts at once. */
  #rim = 0
  /** The push that has led onto the sheet, or off it, does not go on walking there. */
  #pushed = false
  /** The light has gone a step, and the stick or the cross is held since. */
  #walking = false
  /** Somebody is looked at closely. */
  #reads = false
  /** How the stick was pushed when something new began: a walk to somebody, a wheel, a page. Until it rests or turns it means the old thing. */
  #carried: Spot | null = null
  #climbing = 0
  /** The light was led onto the sheet. A deed it was on may have been taken off. */
  #reading = false
  /** Until the right stick turns something again. */
  #turned = 0
  #before = { turn: '', armed: 'null', attacks: 0, page: null as string | null, popped: null as Element | null, mode: '', lit: false, stands: null as 'overture' | 'meeting' | null }

  constructor(studio: Studio, stage: Stage) {
    this.#studio = studio
    this.#stage = stage
    this.#at = this.#middle()
    studio.enterBar = () => this.#enterBar()
    studio.readSheet = () => this.readSheet()
    studio.deeds = () => this.#deeds()
    // A press on the line of hints does what the button would do.
    studio.press = (control, hold) => {
      const deed = this.#deeds()[control]
      this.#calm = 0
      if (hold) deed?.hold?.run()
      else deed?.run?.()
    }
  }
  /** Something lies above the table, or one is in the bar, and the keys are for that. */
  get opens(): boolean { const { desk } = this.#studio; return this.#onSheet || Boolean(desk?.wheel || desk?.light || desk?.opened != null) || PadFocus.asked !== null || document.querySelector(`${WINDOW}, ${ENDING}`) !== null }
  /** A key was pressed. Says whether it is meant for what is open. */
  type(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'repeat' | 'target'>): boolean {
    const field = isField(event.target as Element | null)
    // Whoever has clicked into a field and written there is done with Enter, before any light is on.
    const form = field && event.key === 'Enter' && !this.#byKeys && this.opens ? (event.target as HTMLInputElement).form : null
    if (form) { form.requestSubmit(); return true }
    // A letter that a page has given to one of its buttons.
    const own = !field && !event.repeat && /^[a-z]$/i.test(event.key) && PadFocus.asked === null ? document.querySelector<HTMLButtonElement>(`${WINDOW} [data-ui-letter="${event.key.toLowerCase()}"]:not(:disabled)`) : null
    if (own) { own.click(); return true }
    const taken = this.opens && this.keys.press(event, field)
    this.#byKeys ||= taken
    return taken
  }
  /** Opens a wheel that stays as long as the key is held. */
  wheel(kind: WheelKind, key: string): void {
    const { desk } = this.#studio
    // The second tap closes what the first one left open.
    if (desk?.wheel?.kind === kind) return desk.setWheel(null)
    this.keys.hold(key, HOLDS[kind], false)
    this.#wheelKey = true
    this.#spun = 0
    desk?.setWheel({ kind, picked: null })
  }
  /** Somebody took the mouse: what is open belongs to it until the next key. */
  mouse(): void { this.#byKeys = false }
  get #score() { return this.#studio.session?.score ?? null }
  /** The light is on the score. */
  get #onSheet(): boolean { const on = this.#focus.element; return Boolean(this.#score?.open && this.#studio.pad.hud && on && (on.closest(SHEET) || (this.#reading && !on.isConnected))) && !PadFocus.asked }
  /** Onto the sheet with a key. */
  readSheet(): void {
    this.#byKeys = true
    this.#studio.setPad({ active: true, keys: true })
    // What has changed since the last look must not take the light away again.
    this.#notice()
    this.#climb()
  }
  /** Onto the sheet: to the note that is looked at, the last one that was written, or whatever is there. */
  #climb(): void {
    const score = this.#score
    if (!score?.open || score.playing || !document.querySelector(SHEET)) return
    this.#studio.desk?.leaveBar()
    this.#pushed = true
    this.#climbing = 0
    const open = score.notes.filter((n) => n.fate === 'open')
    const id = open.some((n) => n.note.id === score.selected) ? score.selected : open.at(-1)?.note.id
    this.#reading = true
    this.#enter(id == null ? SHEET : `[data-note="${id}"]`, SHEET)
    this.#regard()
  }
  /** Back to the people. */
  #down(): void {
    this.#pushed = true
    this.#leave()
    this.#score?.select(null)
  }
  /** Whatever note the light is on is looked at. */
  #regard(): void {
    const score = this.#score
    const id = this.#focus.element?.dataset['note']
    if (score?.open && !score.playing && id !== undefined && !(score.looking && score.selected === Number(id))) score.select(Number(id))
  }
  /** Into the bar with a key: from now on the keys walk through it. */
  #enterBar(): void {
    this.#studio.desk?.enterBar()
    this.showLight()
  }
  /** Something with the light in it was opened by a key. */
  showLight(): void {
    if (!this.#studio.desk?.light || this.#studio.pad.active) return
    this.#byKeys = true
    this.#studio.setPad({ active: true, keys: true })
  }
  step(pads: readonly (RawPad | null)[], dt: number): void {
    this.#afterFight(dt)
    const [own, typed] = [this.#reader.read(pads, dt), this.keys.read(dt)]
    const { pad } = this.#studio
    const now = together(own, typed)
    if (own.used) this.#byKeys = false
    const byKeys = this.#byKeys && this.opens
    let fresh = false
    // Whoever puts the controller down and goes on with the keys sees keys, and can write in a field.
    if (own.used || (byKeys && !(pad.active && pad.keys))) {
      if (!pad.active) this.#before.turn = ''
      fresh = !pad.active && byKeys && !this.#studio.desk?.light
      // A group was opened with the mouse, and now the keys or a controller go on in it.
      const { desk } = this.#studio
      if (!pad.active && desk?.opened != null && !desk.light) desk.openGroup(desk.opened)
      this.#studio.setPad({ active: true, keys: byKeys, type: own.used ? own.type : pad.type })
    } else if (pad.keys && !byKeys) this.#studio.setPad({ active: false, keys: false })
    if (this.#pushed && !now.left.x && !now.left.y && !WAYS.some((it) => now.held.has(it))) this.#pushed = false
    if (this.#pushed) Object.assign(now, { nav: null, left: { x: 0, y: 0 } })
    const wheel = this.#studio.desk?.wheel
    // Whoever opens a wheel while walking has not chosen anything yet.
    if (wheel && this.#spun === 0) (this.#left = null, this.#carry(now))
    if (this.#carried && !carries(this.#carried, now.left)) this.#carried = null
    if (this.#carried) Object.assign(now, { left: { x: 0, y: 0 } }, WAYS.some((it) => now.held.has(it)) ? {} : { nav: null })
    this.#spun = wheel ? this.#spun + dt : 0
    // The same when somebody is looked at closely, and when that window is closed again.
    const reading = Boolean(this.#studio.desk?.bestiary?.looking)
    if (reading !== this.#reads) (this.#reads = reading, this.#carry(now), this.#carried && Object.assign(now, { left: { x: 0, y: 0 } }))
    if (!now.left.x && !now.left.y && !WAYS.some((it) => now.held.has(it))) this.#walking = false
    if (!wheel) this.#wheelKey = false
    if (!this.#studio.pad.active) {
      if (wheel) this.#spin(wheel.kind, now, dt)
      return this.#rest()
    }
    this.#calm = Math.max(0, this.#calm - dt)
    this.#notice()
    // The first Enter only shows where one is, unless there is just one thing to do. Keys that stand in the line below mean what they say at once.
    if (fresh) this.#calm = now.pressed.has('a') && !this.#oneWay ? STARTLED : 0
    this.#words.keep(this.#pageOfWords)
    if (wheel) this.#spin(wheel.kind, now, dt)
    else if (this.#words.active) {
      if (now.nav) this.#words.move(now.nav, this.#pageOfWords)
    } else {
      const { tale } = this.#studio
      if (tale?.map && !PadFocus.asked) {
        if (this.#studio.desk?.inQuests && isJoined(this.#studio)) this.#quests(now, dt)
        else this.#chart(tale.map, now, dt)
        tale.steer(null)
      } else {
        this.#look(now, dt)
        this.#light()
        if (this.#studio.pad.hud) this.#walk((fresh && !sure()) || this.#crosses(now) ? { ...now, nav: null } : now)
        else this.#point(now, dt)
      }
    }
    const deeds = this.#deeds()
    // Whoever does something on the road is still pushing the stick. Without this it would call the way there off again.
    if (this.#roaming?.roaming && !this.#studio.pad.hud && (['a', 'x', 'y'] as const).some((it) => now.pressed.has(it) && deeds[it]?.words)) this.#carry(now)
    this.#runner.step(deeds, now, dt)
    if (now.released.has('a')) this.#drop()
    if (now.released.has('lb') || now.released.has('rb')) this.#studio.desk?.unpeek()
    this.#show()
    // After a press other things may be possible already.
    // A line of the log can be read where it stands. Below it would only take the room of the hints.
    this.#studio.setPad({ hints: hintsOf(this.#deeds()), everybody: this.#everybody, holding: this.#runner.holding === 'y' ? 'y' : null, words: this.#studio.pad.hud && !this.#inBar() && !this.#focus.element?.closest('.g-log-lines') ? this.#focus.words : null })
  }
  /** However a fight ends, and whoever has the mouse then: from now on the stick walks. */
  #afterFight(dt: number): void {
    const { tale } = this.#studio
    const fights = tale ? tale.fighting : Boolean(this.#studio.commander)
    if (this.#fought && !fights) {
      this.#stick = 'move'
      this.#handed = AFTER_FIGHT
      this.#studio.desk?.leaveBar()
    } else if (tale?.roaming) this.#handed = Math.max(0, this.#handed - dt)
    this.#fought = fights
  }
  /** The page has something of its own for this direction of the cross. Then only the stick moves the light. */
  #crosses(now: PadState): boolean {
    const way = WAYS.find((it) => now.held.has(it))
    return way !== undefined && this.#deeds()[way]?.run !== undefined
  }
  /** In a conversation: something to skip, to read on, or a single answer. After a night or a fight: a single button. Or the question shows plainly what the first press does. */
  get #oneWay(): boolean {
    const tale = this.#studio.tale
    if (tale?.hurdle && tale.roaming) return true
    // The plate says what every button does.
    if (tale?.meeting || this.#studio.overture.now) return true
    // The note beside the map says what is picked, and what a press does.
    if (tale?.map && (tale.map.chosen || tale.map.place)) return true
    return Boolean(tale?.talk && (tale.busy || tale.readOn || tale.talk.view.options.length === 1)) || document.querySelectorAll(`${ENDING} button`).length === 1 || sure()
  }
  /** Somebody took the mouse. */
  #rest(): void {
    this.#words.close()
    this.#studio.desk?.dim()
    this.#before.lit = false
    this.#idle = PadFocus.asked
    this.#roaming?.steer(null)
    // Whoever has the mouse can press the hints of a window too.
    this.#studio.setPad({ hints: this.opens ? hintsOf(this.#deeds()) : [] })
    if (!this.#stage.pointing) return
    this.#before.popped = null
    this.#before.page = null
    this.#stage.pointing = false
    this.#stage.setPointer(null)
    this.#focus.mark(null)
    this.#studio.setPad({ hud: false, everybody: false, words: null, at: null, holding: null })
    this.#drop()
    this.#runner.forget()
  }
  #middle(): Spot { return { x: this.#stage.camera.target.x, y: this.#stage.camera.target.z } }

  #look(now: PadState, dt: number): void {
    const { camera } = this.#stage
    // Looking closely at somebody there is nothing to choose: the left thumb scrolls too, and the right one stays on the buttons.
    const right = this.#before.page === 'look' && !PadFocus.asked ? { x: now.right.x, y: reads(now) } : now.right
    if (this.#studio.making && PadFocus.asked?.matches('[data-page=hero]')) {
      if (right.x) this.#studio.turnHero(right.x * TURN * dt)
      // What stands beside the figure can be longer than its place.
      if (right.y) this.#scroller(PadFocus.asked)?.scrollBy(0, right.y * dt * 900)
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

  /** The text beside the map is longer than its place. */
  #hasMore(): boolean {
    const text = document.querySelector('.g-quests > .g-reading')
    return text !== null && text.scrollHeight > text.clientHeight + 4
  }
  /** The map: the left stick moves the pointer, and the view comes along. The right one comes closer. */
  #chart(map: Atlas, { left, right }: PadState, dt: number): void {
    if (right.y) map.zoomBy(Math.exp(-right.y * ZOOM * dt), map.pointer)
    // On the edge beside the quests a new push to the left leads to them. So does one that goes on for a moment, but not one that has only just come there.
    const onRim = map.pointer.x <= 0.5
    if (left.x > -0.6) this.#rim = onRim ? OVER : 0
    else if (onRim && isJoined(this.#studio)) {
      if (this.#rim >= OVER) { this.#rim = 0; this.#studio.desk!.inQuests = true; return }
      this.#rim += dt
    }
    if (!left.x && !left.y) return
    const pace = (dt * Math.max(...map.map.size) * 0.45) / map.view.zoom
    map.move(left.x * pace, left.y * pace)
  }
  /** The quests beside the map. The one the light is on is read, and shows on the land. */
  #quests(now: PadState, dt: number): void {
    this.#look(now, dt)
    this.#focus.keep('[data-ui-start]')
    if (now.nav === 'right') this.#studio.desk!.inQuests = false
    // The list is one column. Whoever comes from the map is still pushing to the left.
    else if (now.nav && now.nav !== 'left') this.#focus.move(now.nav, '.g-quests')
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
      if (!popped && !desk?.page && !this.#inBar() && !this.#onSheet) this.#leave()
      this.#jump(commander.middleOf(commander.actor) ?? this.#at)
    }
    if (roaming?.roaming && before.turn !== `roaming ${roaming.leader}`) {
      before.turn = `roaming ${roaming.leader}`
      const at = roaming.leader && roaming.middleOf(roaming.leader)
      if (at && !this.#inBar() && !desk?.page) this.#home(roaming)
    }
    const armed = JSON.stringify(roaming ? roaming.strike ? ['strike', roaming.strike.who, roaming.strike.ability.key] : roaming.deed ? [roaming.deed.who, roaming.deed.ability.key, roaming.deed.chosen.length] : roaming.armed || null : commander?.armed ?? null)
    if (armed !== before.armed) {
      const struck = before.armed.startsWith('[')
      before.armed = armed
      this.#everybody = false
      if (!roaming) this.#aim()
      else if (roaming.strike) this.#aimStrike(roaming.strike.commander)
      else if (roaming.deed) {
        this.#choose(roaming.targets()[0] ?? null)
        // The camera is there, but the light is on the button: what looks chosen is what A does.
        if (roaming.offersAll) [this.#picked, this.#everybody] = [null, true]
      }
      else if (struck && roaming.roaming && !this.#inBar()) this.#home(roaming)
    }
    // One more attack, and nobody left where the pointer is: it goes to the next one by itself.
    const rest = commander?.actor ? commander.attacksLeft : null
    const attacks = rest?.left ?? 0
    if (commander?.actor && attacks !== before.attacks) {
      before.attacks = attacks
      const { armed: aimed, hit } = commander
      if (rest?.reach && aimed?.kind === 'full-attack' && !commander.targets().includes(hit?.actor ?? '')) this.#aim()
    }
    // Whoever was pressing something when time stopped did not mean this.
    const stands = this.#studio.overture.now ? 'overture' : tale?.meeting ? 'meeting' : null
    if (stands !== before.stands) {
      before.stands = stands
      if (stands) this.#calm = STARTLED
    }
    if (popped !== before.popped) {
      const asked = before.popped
      before.popped = popped
      this.#calm = popped && popped === this.#idle ? 0 : STARTLED
      this.#idle = null
      if (popped?.matches(ENDING)) desk?.leaveBar()
      if (popped) this.#enter('[data-first]', ENDING)
      // The score has asked something: afterwards the light is on it again.
      else if (asked?.matches('.g-helpers, .g-written-ask') && this.#score?.open && !this.#score.playing) this.#climb()
      else if (!openChapter(this.#studio) && !this.#studio.recap.open && !tale?.goods && !desk?.bestiary.looking) this.#leave()
    }
    const chapter = openChapter(this.#studio)
    const page = this.#studio.recap.now ? (document.querySelector('[data-ui-window=replay]') ? 'replay' : null) : tale?.goods ? 'goods' : chapter ? `${chapter}${isBehind(desk?.page) ? ` ${desk!.page}` : ''} ${desk?.selected}${chapter === 'map' && desk?.inQuests ? ' quests' : ''}` : desk?.bestiary.looking ? 'look' : null
    if (page !== before.page && (page === null || document.querySelector(WINDOW))) {
      const opened = before.page === null || before.page.split(' ')[0] !== page?.split(' ')[0]
      before.page = page
      // The map has a pointer of its own.
      if (page === null || (chapter === 'map' && !desk?.inQuests)) { if (!popped) this.#leave() }
      else if (!popped && (opened || !this.#focus.element?.isConnected)) this.#enter('[data-ui-start]', '.g-page', WINDOW)
    }
  }
  /** The light in the bar is a matter of the desk: the mark follows it. */
  #light(): void {
    const { desk } = this.#studio
    const before = this.#before
    if (PadFocus.asked) return
    const chapter = openChapter(this.#studio)
    if (desk?.light && ((chapter && chapter !== 'skills') || this.#studio.tale?.goods)) desk.leaveBar()
    const lit = Boolean(desk?.light)
    if (desk?.light) {
      const it = document.querySelector<HTMLElement>(`[data-place="${nameOfPlace(desk.light)}"] > .g-slot`)
      if (it) this.#focus.mark(it)
      if (it && !this.#studio.pad.hud) this.#studio.setPad({ hud: true })
    } else if (before.lit && (!this.#focus.element || this.#focus.element.closest('[data-place]'))) {
      if (chapter === 'skills') this.#enter('[data-ui-start]')
      else this.#leave()
    }
    before.lit = lit
  }
  /** Something new is armed: the pointer goes to whom it is meant for. */
  #aim(): void {
    const { commander } = this.#studio
    if (!commander?.armed || !commander.actor) return
    const { kind } = commander.armed
    if (kind === 'withdraw' || kind === 'crawl' || commander.aiming()?.option.kind === 'self') return
    const at = commander.aimsFirst()
    if (at) this.#jump(at)
  }
  /** On the road the same: from now on the stick points, whatever it did before. */
  #aimStrike(commander: Aiming): void {
    if (commander.aiming()?.option.kind === 'self') return
    const at = commander.aimsFirst()
    this.#picked = null
    if (!at) return
    this.#height = at.height ?? 0
    this.#jump(at)
  }
  /** On the road the light goes to somebody a deed is meant for. */
  #choose(id: string | null): void {
    const point = id && this.#roaming?.middleOf(id)
    if (!point) return
    this.#picked = { actor: id, point, square: null, thing: null }
    this.#everybody = false
    this.#height = point.height ?? 0
    this.#jump(point)
  }
  #jump(to: Spot): void {
    this.#height = to.height ?? 0
    this.#at = { ...to }
    this.#pull()
  }
  #pull(): void {
    const { camera } = this.#stage
    const { x, y } = follow(this.#middle(), this.#at, camera.distance * 0.16)
    camera.look(x, y)
  }

  // ---- what the buttons do ----

  /** Where words of the rules can be read: what is asked, or the window that is open. */
  get #pageOfWords(): Element | null { return PadFocus.asked ?? document.querySelector(WINDOW) }
  /** What every button does now. Held, the right stick tells what something is: on the road what can be used, in a window the marked words of the rules. */
  #deeds(): Deeds {
    if (this.#words.active) return this.#wording()
    const deeds = resolve(this.#layers())
    const page = this.#studio.desk?.wheel ? null : this.#pageOfWords
    if (deeds.rs?.hold || !WordWalk.any(page)) return deeds
    return { ...deeds, rs: { words: '', ...deeds.rs, quiet: false, hold: { words: 'Explain words', after: LONGER, run: () => this.#words.begin(page, this.#focus.element) } } }
  }
  /** While the words are read. */
  #wording(): Deeds {
    const { inside, deeper } = this.#words
    return {
      ...nothing, 'left-stick': { words: '', quiet: true }, dpad: { words: 'Next word' },
      a: { words: deeper ? (inside ? 'Explain this' : 'Into the card') : '', run: () => this.#words.press() },
      b: { words: inside ? 'Back' : 'Done', run: () => this.#words.back() }, rs: { words: '', run: () => this.#words.close() },
    }
  }
  #layers(): Layer[] {
    // Behind the screen that shows while something loads there is nothing to press.
    if (this.#studio.arrival?.holds) return [{ name: 'loading', stops: true, deeds: nothing }]
    const { menu } = this.#studio
    if (!menu) return this.#play()
    const start = { words: 'Menu', quiet: true, run: () => menu.toggle() }
    if (menu.showing) {
      const page = this.#buttons()
      return [{ name: 'menu', stops: true, deeds: { ...page.deeds, ...(PadFocus.asked ? {} : { a: { words: 'Go on', run: () => { if (this.#calm === 0) menu.back() } } }), start: page.deeds.start ?? { ...start, words: 'Play' }, b: this.#focus.element?.dataset['uiBack'] !== undefined || keyed(PadFocus.asked).some((it) => it.control === 'b') ? page.deeds.b : { words: PadFocus.asked?.dataset['uiRoot'] !== undefined ? '' : 'Back', run: () => menu.back() } } }]
    }
    return [...this.#play(), { name: 'around', deeds: { start } }]
  }
  #play(): Layer[] {
    const { desk, commander } = this.#studio
    const common: Layer = { name: 'everywhere', deeds: {
      start: { words: 'Top', quiet: true, run: () => this.#enter('header') },
      back: { words: 'Help', quiet: true, run: () => document.querySelector<HTMLElement>('[data-pad=help]')?.click() },
    } }
    // Behind the screen on which a hero is made nothing can be reached.
    if (this.#studio.making) return [{ name: 'making', deeds: nothing }, this.#buttons()]
    if (desk?.wheel) return [{ name: 'wheel', stops: true, deeds: { 'left-stick': { words: 'Choose' }, a: { words: 'Take it', run: () => pickWheel(this.#studio, desk.wheel?.picked ?? null) }, b: { words: 'Never mind', run: () => desk.setWheel(null) }, ...this.#letGo(desk.wheel) } }]
    if (!commander || !desk) return this.#studio.pad.hud || PadFocus.asked ? [common, this.#editing(), this.#buttons()] : [common, this.#editing()]
    const roaming = this.#roaming
    if (roaming?.showing) return [{ name: 'sequence', stops: true, deeds: { ...nothing, a: { words: 'Skip', run: () => { if (this.#calm === 0) roaming.skip() } }, b: { words: 'Skip', quiet: true, run: () => roaming.skip() } } }]
    const { dreams } = this.#studio
    if (dreams.holds) return [{ name: 'dream', stops: true, deeds: { ...nothing, a: { words: 'Skip', quiet: true, run: () => { if (this.#calm === 0) dreams.skip() } }, b: { words: 'Skip', quiet: true, run: () => dreams.skip() } } }]
    const { overture } = this.#studio
    const { recap: replay } = this.#studio
    if (replay.now) return [this.#replay(replay)]
    if (overture.now) return [{ name: 'overture', stops: true, deeds: { ...nothing, a: { words: 'Go on', run: () => { if (this.#calm === 0) overture.end() } }, ...Object.fromEntries((['b', 'x', 'y'] as const).map((it) => [it, { words: '', quiet: true, run: () => { if (this.#calm === 0) overture.end() } }])) } }]
    const table = [common, roaming ? this.#roam(roaming) : this.#table()]
    if (roaming?.night) return [...table, { name: 'night', stops: true, deeds: { ...nothing, 'left-stick': { words: '', quiet: true }, a: { words: roaming.raid ? 'To arms' : 'Get up', run: () => { if (this.#calm === 0) void roaming.wake() } }, b: { words: '', run: () => void roaming.wake() } } }]
    if (roaming?.meeting) return [...table, this.#meeting(roaming, roaming.meeting)]
    const { asked } = PadFocus
    if (asked?.dataset['story'] && roaming) return [...table, this.#talk(roaming)]
    if (asked) return [...table, { ...this.#buttons(), stops: true }]
    const { tale } = this.#studio
    if (tale?.goods) return [...table, this.#goods(tale.goods)]
    const chapter = openChapter(this.#studio)
    if (chapter === 'map') return [...table, this.#mapped(tale!, tale!.map!)]
    if (chapter) return [...table, this.#page(chapter)]
    if (desk.bestiary.looking) return [...table, this.#closely(desk.bestiary.looking)]
    if (!this.#studio.pad.hud) return table
    if (this.#onSheet) return [...table, this.#sheet()]
    return this.#inBar() ? [...table, this.#bar()] : [...table, this.#buttons()]
  }
  /** Held, B opens the wheel of weapon sets, where the game has them. */
  #sets(words: string): Pick<Deed, 'hold'> {
    return hasSets(this.#studio) && !this.#score?.open ? { hold: { words, keys: 'Hold Z', after: WHEEL, run: () => this.#studio.desk!.setWheel({ kind: 'sets', picked: null }) } } : {}
  }
  /** The button that holds this wheel open cannot put it away as well: letting go takes what the stick is on. */
  #letGo({ kind, picked }: { kind: WheelKind; picked: number | null }): Deeds {
    return kind === 'sets' && !this.#wheelKey && !this.#byKeys ? { a: { words: '', run: () => pickWheel(this.#studio, picked) }, b: { words: picked === null ? 'Let go: nothing' : 'Let go: take it' } } : {}
  }
  /** Held, the left stick wants no more hints, while one is there. What a short press does stays as it is. */
  #enough(): Pick<Deed, 'hold'> { return this.#studio.firstHint ? { hold: { words: '', after: ENOUGH, run: () => this.#studio.noMoreHints() } } : {} }
  /** Enemies are in sight, and time stands still. */
  #meeting(tale: Tale, { do: what }: NonNullable<Tale['meeting']>): Layer {
    const calm = (run: () => void) => () => { if (this.#calm === 0) run() }
    const quiet = { ...nothing, 'left-stick': { words: '', quiet: true } }
    if (what === 'sight') return { name: 'sight', stops: true, deeds: { ...quiet, a: { words: tale.sneaking ? 'Sneak on' : 'Sneak up', run: calm(() => tale.sneakUp()) }, ...(tale.canStrikeFirst ? { x: { words: 'Strike first', run: calm(() => tale.planStrike()) } } : {}), b: { words: tale.sneaking ? '' : 'Walk on', run: calm(() => tale.goOnWalking()) } } }
    const [hero, enemy] = [tale.otherStrikers.length > 0 ? 'Other hero' : '', tale.otherStruck.length > 0 ? 'Other enemy' : '']
    const some = (tale.plan?.ways.length ?? 0) > 1
    const way = (by: number) => ({ words: '', quiet: true, run: () => tale.nextWay(by) })
    return { name: 'strike-first', stops: true, deeds: {
      ...quiet, ...(some ? { dpad: { words: 'Other skill' }, left: way(-1), right: way(1), up: way(-WAYS_IN_ROW), down: way(WAYS_IN_ROW) } : {}), a: { words: 'Begin the fight', run: calm(() => tale.strikeNow()) }, b: { words: 'Not yet', run: calm(() => tale.goOnWalking()) },
      lt: { words: hero, run: () => tale.nextStriker(-1) }, rt: { words: hero, run: () => tale.nextStriker(1) }, lb: { words: enemy, run: () => tale.nextStruck(-1) }, rb: { words: enemy, run: () => tale.nextStruck(1) },
    } }
  }
  /** Between the fights: walk, talk, open. */
  #roam(tale: Tale): Layer {
    const desk = this.#studio.desk!
    /** The cross leads straight to a page. While something is aimed it leads back to the skills. */
    const straight = (id: ChapterId, words: string) => ({ words: tale.aims ? '' : words, run: () => { if (tale.aims) desk.enterBar(); else goTo(this.#studio, id) } })
    const { deed, strike } = tale
    const wheel = (kind: WheelKind) => () => desk.setWheel({ kind, picked: null })
    const aim = tale.aim(this.#hit)
    // Held on the road Y gets the party ready, whatever a short press does.
    const ready = desk.preparing.isThere && !tale.aims ? { hold: { words: 'Get ready', keys: 'Space', run: () => desk.preparing.open() } } : {}
    const next = (way: 1 | -1) => ({ words: 'Next one', run: () => {
      const marks = tale.marks().sort((a, b) => a.point!.x - b.point!.x || a.point!.y - b.point!.y)
      const here = marks.findIndex((m) => m.actor === (this.#hit?.actor ?? null) && Math.hypot(m.point!.x - this.#at.x, m.point!.y - this.#at.y) < 0.6)
      const id = neighbour(marks.map((_, i) => String(i)), here < 0 ? null : String(here), way)
      if (id === null) return
      this.#picked = marks[Number(id)]!
      this.#everybody = false
      this.#height = this.#picked.point!.height ?? 0
      this.#jump(this.#picked.point!)
    } })
    /** The triggers mean the next hero. While something asks for whom it is, that is the next one it can be meant for: the question stays. */
    const other = (way: 1 | -1) => {
      if (!deed) return { words: desk.party.length > 1 ? 'Other hero' : '', run: () => desk.next(way) }
      const wanted = tale.targets()
      const list = [...desk.party.filter((id) => wanted.includes(id)), ...wanted.filter((id) => !desk.party.includes(id))]
      return { words: this.#everybody ? 'One hero' : list.length > 1 ? 'Other hero' : '', run: () => this.#choose(neighbour(list, this.#hit?.actor ?? null, way)) }
    }
    // Whoever points or counts rounds reads more in the line. What is on a wheel as well makes room.
    const full = this.#stick === 'pointer' || tale.inRounds || strike !== null || deed !== null
    const use = aim?.do === 'use' && aim.uses.length > 0 ? useWords(aim.object, aim.uses[0]!) : 'Look at it'
    const { hurdle, disarmable } = tale
    const { firstHint } = this.#studio
    const away = inTheWay(this.#studio)
    const shut = this.#shut
    /** One step back. Pointing ends last, when B has nothing else to do. */
    const back: Deed = tale.aims || this.#picked ? { words: tale.aims ? 'Back' : 'Never mind', run: () => { desk.unaim(true); if (!tale.deed && !tale.strike) this.#home(tale) } }
      : away ? { words: AWAY, run: away }
        : firstHint ? { words: GOT_IT, run: () => this.#studio.readHint() }
          : shut ?? (this.#stick === 'pointer' ? { words: 'Move', run: () => this.#changeStick(tale) } : { words: '', run: () => { desk.unaim(true); this.#home(tale) } })
    return { name: 'roaming', deeds: {
      back: { words: 'Map', quiet: full && !shut, run: () => { goTo(this.#studio, 'map') }, hold: { words: this.#studio.side === 'log' ? CLOSE_LOG : '', keys: 'L', run: () => this.#log() } },
      'left-stick': { words: deed ? 'Choose' : this.#stick === 'move' && !strike ? 'Walk' : 'Point', quiet: !strike && !deed },
      a: hurdle ? { words: hurdle.found ? 'Go on' : tale.guarded ? 'Open it anyway' : 'Walk through', run: () => { if (this.#calm === 0) void tale.goThrough() } } : this.#everybody && tale.finish !== null ? { words: tale.finish, run: () => { if (this.#calm === 0) tale.confirm() } } : { words: !this.#hit || !aim || aim.do === 'nothing' ? '' : aim.do === 'cast' ? (aim.because === null ? strike!.ability.name : '') : aim.do === 'aid' ? deed!.ability.name : tale.armed || aim.do === 'attack' ? strike?.ability.name ?? 'Attack' : aim.do === 'talk' ? 'Talk' : aim.do === 'use' ? use : aim.do === 'search' ? 'Search' : aim.do === 'trap' ? 'Disarm' : aim.do === 'company' ? 'Rest, or choose' : aim.do === 'open' ? 'Have a look' : 'Go there', run: () => { if (this.#calm === 0 && this.#hit) { const hit = this.#hit; this.#picked = null; void tale.click(hit) } } },
      b: hurdle ? { words: 'Stay here', run: () => tale.decline() } : { ...back, ...(tale.aims || this.#picked ? {} : this.#sets('')) },
      x: disarmable ? { words: `Disarm (${tale.disarmWords(disarmable)})`, run: () => { if (this.#calm === 0) void tale.disarm(disarmable.key) } } : tale.aims ? { words: '', run: () => desk.backToBar() } : this.#skills(),
      left: { ...(hasSets(this.#studio) && !tale.aims ? { words: 'Weapons', run: () => nextFilledSet(this.#studio) } : { words: '', quiet: true, run: () => this.#changeStick(tale) }), ...(desk.party.length > 1 ? { hold: { words: '', keys: 'Shift P', run: () => aloneItem(tale, desk).run() } } : {}) }, up: { ...straight('formation', 'Formation'), ...(!tale.aims && whoRises(this.#studio).length + whoChooses(this.#studio).length > 0 ? { hold: { words: whoRises(this.#studio).length > 0 ? 'New level' : 'Still to choose', keys: 'Shift H', run: () => void openLevel(this.#studio) } } : {}) }, right: straight('gear', 'Gear'), down: { words: tale.sneaking ? 'Walk upright' : 'Sneak', run: () => tale.sneak() },
      y: tale.finish !== null ? { words: tale.finish, run: () => tale.confirm() } : tale.inRounds ? { words: 'End round', run: () => tale.endRound(), ...ready } : tale.busy || tale.walking ? { words: 'Skip', run: () => tale.skip() } : this.#studio.recap.offered && !tale.canTakeAll(this.#hit) ? { words: LOOK_BACK, run: () => this.#studio.recap.page(), ...ready } : { words: tale.canTakeAll(this.#hit) ? 'Take all' : '', run: () => { const hit = this.#hit; this.#picked = null; void tale.takeAll(hit) }, ...ready },
      lb: next(-1), rb: next(1),
      lt: { ...other(-1), hold: { words: 'Menu', after: WHEEL, run: wheel('menu') } },
      rt: { ...other(1), hold: { words: 'Orders', after: WHEEL, run: wheel('orders') } },
      ls: { words: this.#stick === 'move' ? 'Pointer' : 'Move', quiet: this.#stick === 'move', run: () => this.#changeStick(tale), ...this.#enough() },
      rs: { words: 'Back to the party', quiet: true, run: () => this.#home(tale), hold: { words: '', keys: 'Alt', run: () => this.#studio.set({ showUses: !this.#studio.settings.showUses }) } },
    } }
  }
  /** The map has a pointer of its own. The shoulder buttons turn the page, as everywhere in the book. */
  #mapped(tale: Tale, map: Atlas): Layer {
    const { chosen, floor, map: { floors } } = map
    const quest = chosen?.quest ?? null
    const pin = chosen?.kind === 'pin' ? chosen.key : null
    const desk = this.#studio.desk!
    const joined = isJoined(this.#studio)
    const close = this.#way
    const climb = (by: 1 | -1) => ({ words: '', quiet: true, run: () => map.climb(by) })
    if (joined && desk.inQuests) return { name: 'quests', stops: true, deeds: {
      ...nothing, ...this.#leaves(), b: close, back: { ...close, quiet: true }, lt: { words: '', hold: this.#menu }, 'left-stick': { words: '', quiet: true }, dpad: { words: 'Choose' },
      'right-stick': { words: this.#hasMore() ? 'Scroll' : '' },
      a: { words: '' }, right: { words: 'To the map', run: () => { desk.inQuests = false } }, ...this.#own(document.querySelector(WINDOW)),
    } }
    return { name: 'map', stops: true, deeds: {
      ...nothing, 'left-stick': { words: 'Point' }, 'right-stick': { words: 'Closer' }, dpad: { words: joined ? '' : floors.length > 1 ? 'Places, floors' : '' },
      ...this.#leaves(), lt: { words: 'Places', run: () => map.step(-1), hold: this.#menu }, rt: { words: 'Places', run: () => map.step(1) },
      left: joined ? { words: 'Quests', run: () => { desk.inQuests = true } } : { words: '', quiet: true, run: () => map.step(-1) }, right: { words: '', quiet: true, run: () => map.step(1) }, up: floors[floor + 1] ? climb(1) : { words: '', quiet: true }, down: floor > 0 ? climb(-1) : { words: '', quiet: true },
      a: { words: tale.mapDeed ? (tale.mapDeed.do === 'talk' ? 'Go and talk' : 'Go and look') : chosen || map.place ? 'Walk there' : '', run: () => { if (this.#calm === 0) void tale.goOnMap() } },
      x: { words: tale.pinHere ? 'Remove waypoint' : chosen || map.place ? 'Waypoint' : '', run: () => tale.togglePin() },
      y: { words: quest === null && pin === null ? '' : (quest !== null ? tale.follows(quest) : tale.followedPin?.id === pin) ? 'No arrow' : 'Show the way', run: () => tale.followMark() },
      b: close, back: { ...close, quiet: true },
    } }
  }
  /** One step back on the way one came, or out of the book. */
  get #way(): Deed {
    const to = behind(this.#studio)
    return { words: to === null ? 'Close' : `Back: ${nameOf(this.#studio, to)}`, run: () => goBack(this.#studio) }
  }
  /** Held, the left trigger opens the menu on every page as well. */
  get #menu(): NonNullable<Deed['hold']> { return { words: '', after: WHEEL, run: () => this.#studio.desk!.setWheel({ kind: 'menu', picked: null }) } }
  /** Left and right through the pages of this screen. */
  #leaves(): Deeds { return { lb: { words: 'Page', run: () => turnPage(this.#studio, -1) }, rb: { words: 'Page', run: () => turnPage(this.#studio, 1) } } }
  /** What the markup of the open window wants for buttons of its own, and what the marked thing says about itself. */
  #own(area: ParentNode | null): Deeds {
    const deeds: Deeds = {}
    for (const { control, words, keys, press, hold } of keyed(area)) deeds[control] = { words, ...(keys === null ? {} : { keys }), run: () => { if (this.#calm === 0) press() }, ...(hold ? { hold: { words: hold.words, keys: `Hold ${control.toUpperCase()}`, run: hold.press } } : {}) }
    const deed = this.#focus.element?.dataset['deed']
    if (deed !== undefined) deeds['a'] = { words: deed, run: () => { if (this.#calm === 0) this.#focus.press() } }
    Object.assign(deeds, this.#several(deeds['a']))
    if (this.#focus.element?.matches('[data-ui-turn], select, input[type=range]')) deeds['dpad'] ??= { words: 'Choose, change' }
    const { element: on } = this.#focus
    if (on?.dataset['uiBack'] !== undefined) deeds['b'] = { words: on.dataset['uiBack'], run: () => on.dispatchEvent(new CustomEvent('ui-back')) }
    return deeds
  }
  /** The bar, from everywhere. Held: the last skill again. */
  #skills(): Deed {
    const desk = this.#studio.desk!
    const { last } = desk
    // Whoever is pointed at stays in mind: the bar shows how each skill would do against them.
    const enter = () => {
      const id = this.#roaming ? null : this.#hit?.actor
      if (id && id !== this.#studio.commander!.actor) this.#studio.commander!.eye(id)
      desk.enterBar()
    }
    return { words: 'Skills', run: enter, ...(last ? { hold: { words: `${last.name} again`, keys: 'C', after: ONCE_MORE, run: () => desk.again() } } : {}) }
  }
  /** What lies in a list and can go together: X marks it, X held marks a row, A held asks how many. */
  #several(press: Deed | undefined): Deeds {
    const { element: on } = this.#focus
    const deeds: Deeds = {}
    const { uiMark: marked, uiMarkWords: words, uiMany: many, uiManyWords: other } = on?.dataset ?? {}
    if (marked !== undefined) deeds['x'] = { words: words ?? (marked === 'true' ? 'Unmark' : 'Mark'), run: () => { if (this.#calm === 0) markPlace(on) }, hold: { words: 'Mark a row', keys: '⇧ + ← ↑ ↓ →', after: LONGER, run: () => { this.#sweep = marked !== 'true'; markPlace(on, this.#sweep) } } }
    if (many !== undefined && press) deeds['a'] = { ...press, hold: { words: other ?? 'How many', keys: 'N', after: LONGER, run: () => on!.dispatchEvent(new CustomEvent('ui-many')) } }
    return deeds
  }
  /** A page of the book. */
  #page(chapter: ChapterId): Layer {
    const desk = this.#studio.desk!
    const people = screenOf(chapter) === 'hero' || document.querySelector(`${WINDOW} .g-who`) !== null
    const close = () => void goTo(this.#studio, null)
    const deeds: Deeds = {
      ...nothing, 'left-stick': { words: '', quiet: true }, 'right-stick': { words: 'Scroll', quiet: true }, dpad: { words: 'Choose' },
      a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } }, x: { words: '' }, y: { words: '' }, ls: { words: '' }, rs: { words: '' },
      ...this.#leaves(), ...(people && desk.party.length > 1 ? { lt: { words: 'Hero', run: () => desk.next(-1) }, rt: { words: 'Hero', run: () => desk.next(1) } } : { lt: { words: '' }, rt: { words: '' } }),
      back: { words: 'Map', quiet: true, run: () => void toggle(this.#studio, 'map') }, b: this.#way,
      ...this.#own(document.querySelector(WINDOW)),
    }
    if (!desk.changing) deeds['lt'] = { words: '', ...deeds['lt'], hold: deeds['lt']?.hold ?? this.#menu }
    if (chapter === 'skills') return { name: 'skills', stops: true, deeds: { ...deeds, ...this.#changing() } }
    if (chapter === 'gear' && desk.pack.picks.length > 0) deeds['b'] = { words: 'Drop the marks', run: () => desk.setPack({ picks: [] }) }
    else if (isBehind(desk.page)) deeds['b'] = {
      // Whoever came from a question goes back to it.
      words: 'Back', run: () => { if (this.#studio.session?.snapshot.question) close(); else desk.open('hero') },
    }
    return { name: chapter, deeds, stops: true }
  }
  /** The book of skills with the bar below it. What the rows of the book can do stands in the markup. */
  #changing(): Deeds {
    const desk = this.#studio.desk!
    const { carried, changing, light, marks } = desk
    const calm = (run: () => void) => () => { if (this.#calm === 0) run() }
    const there = light ? desk.bar(desk.selected!)[light.slot] ?? null : null
    const inside = light?.i !== undefined
    const own = light !== null && carried?.from?.slot === light.slot
    const back: Deed = carried ? { words: 'Put back', run: () => void desk.drop() }
      : inside ? { words: 'Close the group', run: () => void desk.closeGroup() }
      : marks.length > 0 ? { words: 'Drop the marks', run: () => void desk.dropMarks() }
      : { words: 'Done', run: () => desk.done() }
    // In the book Y leads to the tags, which the markup says.
    const deeds: Deeds = { b: back, ...(light ? { y: { words: '', run: () => desk.done() } } : {}), back: { words: desk.canUndo ? 'Undo' : '', run: () => desk.undo() } }
    // Whoever came from the bar stays with it: these buttons go to and fro. In the book they turn the page, as everywhere.
    if (carried && light) for (const [control, by] of [['lb', -1], ['rb', 1]] as const) deeds[control] = { words: 'Page', run: () => desk.turnPage(by) }
    else if (changing) for (const control of ['lb', 'rb'] as const) deeds[control] = { words: light ? 'To the book' : 'To the bar', run: () => { if (light) desk.setLight(null); else desk.enterBar({ slot: this.#slot >= PLACES && this.#slot < STRIP ? this.#slot : PLACES }) } }
    if (!light) return deeds
    deeds['rs'] = { words: 'When this page comes up', run: () => desk.markPage() }
    const group = opens(there)
    if (carried) {
      deeds['a'] = { words: own && !inside ? 'Leave it here' : inside && !own ? 'Into the group, here' : there ? 'Swap' : 'Lay it here', run: calm(() => desk.layDown()) }
      deeds['x'] = { words: there && !own ? 'Put together' : '', run: calm(() => { if (there && !own) desk.together() }) }
    } else {
      deeds['a'] = { words: there ? 'Take it up' : 'Fill it', run: calm(() => { if (there) desk.layDown(); else desk.setLight(null) }) }
      deeds['x'] = { words: there ? 'Off the bar' : '', run: calm(() => desk.together()) }
    }
    deeds['up'] = { words: group && !inside && !(carried && isGroup(carried.what)) ? 'Into the group' : '', quiet: true }
    return deeds
  }
  /** Looking back at a fight: its film, or the page after it. What the buttons of the page do stands in the markup. */
  #replay(replay: Replay): Layer {
    const calm = (run: () => void) => () => { if (this.#calm === 0) run() }
    const quiet = { ...nothing, 'left-stick': { words: '', quiet: true } }
    if (replay.now?.at === 'film') {
      const { film: { list, index, back } } = replay.now
      const next = { words: '', quiet: true, run: () => replay.step(1) }
      const before = { words: index > 0 ? 'Before' : list.length > 1 ? 'Once more' : '', run: () => replay.step(-1) }
      return { name: 'replay', stops: true, deeds: { ...quiet, a: { words: index + 1 < list.length ? 'Next' : 'To the page', run: calm(() => replay.step(1)) }, b: { words: back ? 'Back' : 'Skip the film', run: calm(() => replay.page()) }, lb: before, rb: next, left: { ...before, words: '', quiet: true }, right: next } }
    }
    return { name: 'replay', stops: true, deeds: { ...quiet, 'right-stick': { words: '', quiet: true }, dpad: { words: 'Choose' }, a: { words: 'Press', run: calm(() => this.#focus.press()) }, ...this.#own(document.querySelector(WINDOW)) } }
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
      // A step that has not been taken yet can be called off like a talk.
      b: { words: !tale.asking ? 'Walk away' : tale.asking.talk ? '' : tale.asking.question.options[1]!.text, run: () => void tale.leave() },
    } }
  }
  #table(): Layer {
    const { desk, commander, firstHint } = this.#studio
    const away = inTheWay(this.#studio)
    const shut = this.#shut
    const { actor, armed, chosen, session } = commander!
    const waits = Boolean(commander!.waitsForYes)
    const aims = armed !== null || waits
    const wheel = (kind: WheelKind) => () => desk!.setWheel({ kind, picked: null })
    const closely = { words: desk!.bestiary.foes.length > 0 ? 'Look closely' : '', run: () => void this.#studio.lookClosely(this.#hit?.actor) }
    const panels: Deeds = {
      lt: { words: desk!.party.length > 1 ? 'Other hero' : '', quiet: true, run: () => desk!.next(-1), hold: { words: 'Menu', after: WHEEL, run: wheel('menu') } },
      rt: { words: desk!.party.length > 1 ? 'Other hero' : '', quiet: true, run: () => desk!.next(1), hold: { words: '', after: WHEEL, run: wheel('party') } },
      x: this.#skills(), ...nothing,
      back: this.#logs(),
      ls: { words: 'Back to the acting one', quiet: true, run: () => { if (actor) (this.#at = commander!.middleOf(actor) ?? this.#at, this.#stage.camera.look(this.#at.x, this.#at.y)) }, ...this.#enough() },
    }
    if (!actor) return { name: 'watching', deeds: { ...panels, ...(shut ? { b: shut } : {}), y: session.snapshot.busy ? { words: 'Skip', run: () => session.skip() } : closely } }
    const seen = (at: Parameters<Stage['toScreen']>[0]) => this.#stage.toScreen(at)
    const target = (way: 1 | -1) => ({ words: 'Next one', run: () => {
      const next = neighbour(commander!.targetsAcross((at) => seen(at).x), commander!.hitAt(this.#spot).actor, way)
      const at = next && commander!.middleOf(next)
      if (at) this.#jump(at)
    } })
    const beside = Object.fromEntries(WAYS.map((way) => [way, { words: '', quiet: true, run: () => {
      const spots = commander!.targets().flatMap((id) => { const at = commander!.middleOf(id); return at ? [{ ...seen(at), at }] : [] })
      const next = towards(seen(this.#at), spots, way)
      if (next) this.#jump(next.at)
      // Above the topmost one lies the sheet.
      else if (way === 'up') this.#climb()
    } }])) as Deeds
    return { name: 'table', deeds: {
      ...panels, ...beside, dpad: { words: 'Next target', quiet: true },
      a: { words: waits ? 'Yes, go' : armed ? 'There' : 'Go or strike', run: () => {
        if (this.#calm > 0) return
        if (this.#hit?.actor) this.#studio.inspect(this.#hit.actor)
        commander!.click(this.#hit)
      } },
      b: { words: aims ? 'Back' : session.score.open ? session.score.notes.some((n) => n.fate === 'open') ? 'Take back' : 'Put it away' : away ? AWAY : firstHint ? GOT_IT : shut?.words ?? '', run: () => { if (!aims && !session.score.open && away) return away(); if (!aims && !session.score.open && firstHint) return this.#studio.readHint(); if (!aims && !session.score.open && shut) return shut.run(); if (!desk!.unaim(true) && !session.score.undo()) session.score.close() }, ...(aims || session.score.open ? {} : this.#sets('Weapon sets')) },
      ...(armed ? { x: { words: '', run: () => desk!.backToBar() } } : {}),
      y: session.score.open
        ? { words: chosen.length > 0 ? 'Do it' : 'Sheet', run: () => { if (chosen.length > 0) commander!.confirm(); else this.#climb() }, ...this.#plays() }
        : { ...(chosen.length > 0 ? { words: 'Do it', run: () => { commander!.confirm() } } : closely), ...this.#ends('Space') },
      lb: target(-1), rb: target(1), rs: this.#gather(),
    } }
  }
  /** The window about one enemy. The shoulders go to the next one, and the pointer comes along. */
  #closely(id: string): Layer {
    const { desk, commander } = this.#studio
    const { bestiary, party } = desk!
    const across = (who: string) => { const at = commander!.middleOf(who); return at ? this.#stage.toScreen(at).x : 0 }
    const next = (way: 1 | -1) => ({ words: bestiary.foes.length > 1 ? 'Next enemy' : '', run: () => {
      const to = neighbour([...bestiary.foes].sort((a, b) => across(a) - across(b)), id, way)
      const at = to && commander!.middleOf(to)
      if (at) (this.#jump(at), this.#studio.lookClosely(to))
    } })
    const hero = (way: 1 | -1) => ({ words: party.length > 1 ? 'Hero' : '', run: () => desk!.next(way) })
    const close = () => void bestiary.look(null)
    return { name: 'closely', stops: true, deeds: {
      ...nothing, 'left-stick': { words: 'Read' }, 'right-stick': { words: 'Read' }, dpad: { words: '' }, a: { words: 'Press', run: () => { if (this.#calm === 0) this.#focus.press() } }, x: { words: '' }, ls: { words: '' }, rs: { words: '' }, back: { words: '' },
      lb: next(-1), rb: next(1), lt: hero(-1), rt: hero(1), y: { words: '', run: close }, b: { words: 'Back', run: close }, ...this.#own(document.querySelector(WINDOW)),
    } }
  }
  /** The score: walking among the notes, and what can be done with the one that is looked at. */
  #sheet(): Layer {
    const { desk } = this.#studio
    const score = this.#score!
    const { element: on } = this.#focus
    const note = score.notes.find((n) => String(n.note.id) === on?.dataset['note'])
    const open = note?.fate === 'open'
    const move = (by: 1 | -1) => ({ words: open ? 'Earlier, later' : '', run: () => { if (open) score.move(note.note.id, note.beat + by) } })
    const hero = (by: 1 | -1) => ({ words: 'Other hero', quiet: true, run: () => desk!.next(by) })
    const down = () => this.#down()
    return { name: 'score', stops: true, deeds: {
      ...nothing, 'left-stick': { words: '', quiet: true }, dpad: { words: 'Walk' },
      a: { words: note ? open ? 'Who can help?' : '' : 'Press', run: () => { if (this.#calm > 0) return; if (!note) this.#focus.press(); else if (open) score.ask(note.note.id) } },
      x: { words: open ? 'Off the sheet' : '', run: () => { if (!open) return; score.remove(note.note.id); if (!score.notes.length) down() } },
      lb: move(-1), rb: move(1), lt: hero(-1), rt: hero(1), rs: this.#gather(),
      y: { words: 'People', run: down, ...this.#plays() }, b: { words: '', run: down },
    } }
  }
  /** All of them together. If it can't be done, it says why, but the line does not offer it. */
  #gather(): Deed { const { gathering } = this.#score!; return { words: gathering ? 'Gather' : '', run: () => this.#score!.meet(true) } }
  /** Held, so that nobody plays by accident. */
  #plays(): Pick<Deed, 'hold'> {
    const score = this.#score!
    return score.ready ? { hold: { words: 'Play', keys: 'Space', run: () => { this.#leave(); void score.play() } } } : {}
  }
  /** Held, Y ends the turn, wherever the light is. In the score it plays instead. `keys`: what else does it, where the keyboard is not busy walking. */
  #ends(keys?: string): Pick<Deed, 'hold'> {
    const { commander, desk, tale } = this.#studio
    const roaming = this.#roaming
    if (roaming) return roaming.inRounds ? { hold: { words: 'End round', run: () => { desk?.leaveBar(); void tale!.endRound() } } } : {}
    const actor = commander?.actor
    return actor && !this.#score?.open ? { hold: { words: 'End turn', ...(keys ? { keys } : {}), run: () => { this.#leave(); desk?.leaveBar(); commander.endTurn() } } } : {}
  }
  #inBar(): boolean { return this.#studio.desk?.light != null }
  /** The action bar. */
  #bar(): Layer {
    const desk = this.#studio.desk!
    const light = desk.light!
    const there = desk.selected ? desk.bar(desk.selected)[light.slot] ?? null : null
    const inside = light.i !== undefined
    const many = desk.party.length > 1
    const strip = light.slot >= STRIP
    const group = opens(there) && !inside
    const ability = group ? null : desk.abilityAt(light)
    const pages = desk.selected && !desk.lies(desk.selected) ? desk.pages(desk.selected).length : 1
    /** Tapped: the next page. Held: only a look at it. */
    const page = (by: 1 | -1): Deed => (pages > 1 && !inside ? { words: 'Page', run: () => desk.turnPage(by), hold: { words: '', after: LONGER, run: () => desk.peek(by) } } : { words: '' })
    // Only what is of the bar is said here: the line under it has room for one row, and the wheels are the same as everywhere.
    const wheel = (kind: WheelKind) => () => desk.setWheel({ kind, picked: null })
    return { name: 'bar', deeds: {
      ...nothing,
      'left-stick': { words: '', quiet: true }, dpad: { words: 'Choose' },
      a: { words: strip ? 'Switch off' : !there ? 'Fill it' : group ? 'Open the group' : ability?.on ? 'Switch off' : desk.canLock(ability) ? 'For this round' : ability?.on === false ? 'Switch on' : 'Use it', run: () => { if (this.#calm === 0) desk.press() }, ...(desk.canLock(ability) ? { hold: { words: 'Lock it', after: LONGER, run: () => { if (this.#calm === 0) desk.lock() } } } : inside && ability !== null && ability.on === null ? { hold: { words: 'My choice', after: LONGER, run: () => { if (this.#calm === 0) desk.prefer() } } } : {}) },
      b: { words: inside ? 'Close the group' : 'Back', run: () => { if (!desk.closeGroup()) desk.leaveBar() }, ...this.#sets('Weapon sets') },
      x: { words: '', run: () => void desk.leaveBar() }, y: { words: 'Change the bar', run: () => desk.change(), ...this.#ends() },
      lb: page(-1), rb: page(1),
      lt: { words: many ? 'Other hero' : '', run: () => desk.next(-1), hold: { words: '', after: WHEEL, run: wheel('menu') } },
      rt: { words: many ? 'Other hero' : '', run: () => desk.next(1), hold: { words: '', after: WHEEL, run: wheel(this.#roaming ? 'orders' : 'party') } },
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
      Object.assign(deeds, asked.matches('[data-page=hero]') ? { 'right-stick': { words: 'Turn, read' } } : this.#scroller(asked) ? { 'right-stick': { words: 'Scroll', quiet: true } } : {}, { b: { words: asked instanceof HTMLDialogElement ? 'Close' : '', run: () => { if (this.#studio.choosingNow && asked.matches('[data-ui-window]')) this.#studio.choosingNow.leave(); else if (asked instanceof HTMLDialogElement) asked.close() } } }, this.#own(asked))
      return { name: 'buttons', deeds }
    }
    const shut = this.#focus.element?.closest('.g-side') ? this.#shut : null
    const beside = shut ? { back: this.#logs(), 'right-stick': { words: 'Scroll', quiet: true } } : {}
    const sets = this.#focus.element?.closest(SETS) ? { a: { words: 'Take it', run: () => { if (this.#calm === 0) this.#focus.press() } } } : {}
    const held = this.#focus.element?.closest(SETS) ? this.#sets('Weapon sets') : {}
    return { name: 'buttons', deeds: { ...deeds, ...beside, ...sets, b: shut ?? { words: 'Back', run: () => this.#leave(), ...held }, x: { words: '', run: () => this.#leave() }, y: { words: '', ...this.#ends() }, ...this.#own(null) } }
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

  #carry({ left }: PadState): void { if (left.x || left.y) this.#carried = { ...left } }

  // ---- the wheel ----

  #spin(kind: WheelKind, now: PadState, dt: number): void {
    const desk = this.#studio.desk!
    const picked = wheelIndex(now.left, kind === 'party' ? heroPlaces(desk) : kind === 'sets' ? setsNow(this.#studio, desk.selected!).list.length : WHEEL_SIZE)
    if (picked !== null) {
      desk.setWheel({ kind, picked })
      // Keys have no middle to come back to: what they chose stays until B.
      this.#left = this.#studio.pad.keys ? null : 0
    } else if (this.#left !== null && (this.#left += dt) > SPRUNG) {
      this.#left = null
      desk.setWheel({ kind, picked: null })
    }
    if (!now.released.has(HOLDS[kind])) return
    // Letting go chooses. Without a choice it closes, unless somebody only tapped a key to look at it: then what the mouse happens to lie on is no choice.
    const chosen = desk.wheel?.picked ?? null
    if (chosen === null) this.#carried = null
    else this.#carry(now)
    const { wheel } = desk
    if (picked !== null || this.#spun > TAPPED || !this.#wheelKey) pickWheel(this.#studio, chosen)
    // One wheel has led to the next. Nothing is held any more, so it waits.
    if (desk.wheel && desk.wheel !== wheel) this.#spun = 0
  }

  // ---- buttons on the screen ----

  /** The button of the log. */
  #logs(): Deed { return { words: this.#studio.side === 'log' ? CLOSE_LOG : 'Combat log', run: () => this.#log() } }
  /** What puts the panel at the side away, while one is there: the log, or the numbers of somebody in the fight. */
  get #shut(): { words: string; run: () => void } | null {
    const { side, session } = this.#studio
    if (side === null || (side === 'numbers' && !session?.snapshot.shown.encounter)) return null
    return { words: side === 'log' ? CLOSE_LOG : 'Close', run: () => { this.#leave(); this.#studio.showSide(null) } }
  }
  /** Opens the log with the light on its newest line, or closes it. */
  #log(): void {
    const open = this.#studio.side === 'log'
    if (open) this.#leave()
    this.#studio.showSide(open ? null : 'log')
    // It is drawn first, then the light goes there.
    if (!open) requestAnimationFrame(() => { if (this.#studio.pad.active && this.#studio.side === 'log') this.#enter('[data-newest]', '.g-log') })
  }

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
    this.#reading = false
    this.#focus.mark(null)
    this.#studio.setPad({ hud: false, words: null })
  }
  /** A step through the bar. What is not in it is a matter of the page, or of the buttons beside it. */
  #stepBar(way: Direction): void {
    const desk = this.#studio.desk!
    const from = desk.light!
    const shown = (place: string) => [...document.querySelectorAll<HTMLElement>(`${place} button`)].filter((it) => !it.closest('[data-ui-skip]') && it.checkVisibility())
    // The weapon sets come first, in the row the light is in. Behind them, or without them, the end of the turn.
    const sets = way === 'right' && from.i === undefined && !desk.page ? shown(SETS) : []
    const on = this.#focus.element?.getBoundingClientRect()
    const row = on ? nearest(on, sets.map((it) => it.getBoundingClientRect()), 'right') : null
    const beside = way === 'right' && from.i === undefined && !desk.page ? sets[row ?? 0] ?? shown('.g-ends')[0] : undefined
    const went = desk.walkBar(way)
    if (went && beside && desk.light!.i === undefined && desk.light!.slot <= from.slot) {
      desk.leaveBar()
      this.#focus.mark(beside)
    } else if (!went && way === 'up' && desk.page && !desk.carried) desk.setLight(null)
    // The score and the log stand above the bar.
    else if (!went && way === 'up' && this.#score?.open) this.#climb()
    else if (!went && way === 'up' && document.querySelector('aside')) { desk.leaveBar(); this.#enter('aside') }
  }
  #walk(now: PadState): void {
    const { desk } = this.#studio
    if (desk?.light && !PadFocus.asked) {
      this.#sweep = null
      this.#slot = desk.light.slot
      if (now.nav) this.#stepBar(now.nav)
      return this.#light()
    }
    const sheet = this.#onSheet
    this.#focus.keep('[data-first]', '[data-ui-start]', ENDING, BAR)
    if (!this.#focus.element || (sheet && !this.#onSheet && !PadFocus.asked)) return this.#leave()
    if (sheet) this.#regard()
    if (!now.held.has('x')) this.#sweep = null
    if (now.nav) {
      const { element: from } = this.#focus
      const mark = this.#sweep ?? (this.#byKeys && this.keys.shift ? true : null)
      if (mark !== null) markPlace(from, mark)
      this.#focus.move(now.nav, sheet ? SHEET : null, !this.#byKeys && !WAYS.some((it) => now.held.has(it)))
      // Whoever reads the log with a held stick stays in it. A new push leads out.
      if (this.#walking && from?.closest(LOG) && !this.#focus.element?.closest(LOG)) this.#focus.mark(from)
      this.#walking = true
      const { element: to } = this.#focus
      if (sheet) {
        // Down from the lowest line leads to the people. To the sides one stays among the deeds.
        if (to === from && now.nav === 'down') return this.#down()
        if (from?.dataset['note'] && !to?.dataset['note'] && now.nav !== 'up') this.#focus.mark(from)
        return this.#regard()
      }
      const place = placeNamed(to?.closest<HTMLElement>('[data-place]')?.dataset['place'])
      if (place) return void (desk?.setLight(place), this.#light())
      if (mark !== null && to !== from && to?.closest('[data-ui-group]') === from?.closest('[data-ui-group]')) markPlace(to, mark)
    }
    this.#write()
    const about = this.#focus.element?.dataset['ability'] ?? this.#focus.element?.dataset['about']
    if (about && this.#studio.choosingNow) this.#studio.choosingNow.lightOn(about)
    else if (about) this.#studio.desk?.choose(about)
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
    const strike = roaming?.strike?.commander ?? null
    const deed = roaming?.deed ?? null
    if (roaming && this.#stick === 'move' && !strike && !deed) return this.#lead(roaming, now)
    roaming?.steer(null)
    if (now.left.x || now.left.y) {
      this.#picked = null
      this.#everybody = false
      camera.loose = true
      // The camera went somewhere else meanwhile: go on from what is in the picture.
      const middle = this.#middle()
      if (Math.hypot(middle.x - this.#at.x, middle.y - this.#at.y) > camera.distance * 0.4) this.#at = middle
      const size = (this.#studio.session?.scene ?? editor.scene).size
      const before = this.#at
      this.#at = glide(this.#at, now.left, camera.yaw, dt * camera.distance * GLIDE * (this.#hit?.actor ? 0.6 : 1), size)
      // At the far edge of the scene there is nobody left to point at: the sheet lies above it.
      const stuck = now.left.y < -0.6 && Math.hypot(this.#at.x - before.x, this.#at.y - before.y) < dt * camera.distance * GLIDE * 0.2
      this.#climbing = stuck && this.#score?.open ? this.#climbing + dt : 0
      if (this.#climbing > CLIMB) return this.#climb()
      this.#pull()
    } else if (roaming && deed) {
      const at = roaming.middleOf(this.#picked?.actor ?? this.#meant(roaming) ?? '')
      if (at) this.#settleOn({ x: at.x, y: at.y, height: at.height ?? 0 }, dt)
    } else if (roaming && !strike) {
      const thing = drawn(this.#at, roaming.marks().map(({ point }) => ({ ...point!, reach: 0.8 })))
      if (thing) this.#settleOn({ x: thing.x, y: thing.y }, dt)
    } else if (strike ?? commander) {
      const aiming = (strike ?? commander)!
      const { encounter, creatures } = aiming.session.snapshot.state
      const around = Object.keys(encounter?.positions ?? {}).filter((id) => creatures[id] && !creatures[id].dead).flatMap((id) => {
        const at = aiming.middleOf(id)
        const corner = encounter!.positions[id]!
        return at ? [{ ...at, height: at.height ?? 0, reach: at.x - corner.x + 0.3 }] : []
      }).sort((a, b) => Math.abs(a.height - this.#height) - Math.abs(b.height - this.#height))
      if (!this.#picked) this.#settleOn(this.#nearestTarget(aiming) ?? settle(this.#at, around, aiming.aimsAtCorner()), dt)
    }
    if (roaming) return this.#aimAt(roaming)
    this.#pick()
  }
  /** Who of those a deed can be meant for is closest to the pointer. */
  #meant(tale: Tale): string | null {
    const far = (id: string) => { const at = tale.middleOf(id); return at ? Math.hypot(at.x - this.#at.x, at.y - this.#at.y) : Infinity }
    return tale.targets().reduce<string | null>((best, id) => (best !== null && far(best) <= far(id) ? best : id), null)
  }
  /** What is meant for creatures rests on one of them, however far away the stick was let go. */
  #nearestTarget(commander: Aiming): Spot | null {
    const aim = commander.aiming()
    if (aim ? aim.option.kind !== 'creatures' : !AT_SOMEBODY.includes(commander.armed?.kind ?? '')) return null
    const far = (it: Spot) => Math.hypot(it.x - this.#at.x, it.y - this.#at.y)
    return commander.reachable().flatMap((id) => { const at = commander.middleOf(id); return at ? [{ ...at, height: at.height ?? 0 }] : [] }).reduce<Spot | null>((best, it) => (best && far(best) <= far(it) ? best : it), null)
  }
  /** The pointer between the fights. It stays on its floor, and goes up a stair with it. */
  #aimAt(tale: Tale): void {
    if (!tale.roaming) return
    const { ground } = tale.deps
    const place = ground.locate(this.#at.x, this.#at.y, this.#height)
    if (place) this.#height = ground.heightAt(place)
    // What asks for whom it is always means somebody, also while the pointer is on its way.
    const meant = tale.deed ? this.#meant(tale) : null
    this.#hit = this.#everybody ? null : this.#picked ?? (meant !== null ? { actor: meant, point: tale.middleOf(meant), square: null, thing: null } : (tale.strike?.commander ?? tale).hitAt({ ...this.#at, height: this.#height }))
    if (JSON.stringify(tale.hit) !== JSON.stringify(this.#hit)) this.#studio.point(this.#hit)
  }
  #changeStick(tale: Tale): void {
    if (this.#handed > 0) return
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
    // Somebody stands on a floor. The empty ground says nothing about it.
    if (goal.height !== undefined) this.#height = goal.height
    const f = 1 - Math.exp(-dt * 14)
    const near = Math.hypot(goal.x - this.#at.x, goal.y - this.#at.y) < 0.01
    this.#at = near ? goal : { x: this.#at.x + (goal.x - this.#at.x) * f, y: this.#at.y + (goal.y - this.#at.y) * f }
  }
  #pick(): void {
    const { table } = this.#studio
    const seen = [this.#at.x, this.#at.y, this.#height, this.#studio.session?.snapshot.state, this.#studio.mode, table ? null : this.#stage.camera.camera.position.length()]
    if (this.#hit && seen.every((value, i) => value === this.#seen[i])) {
      if (table && table.hit !== this.#hit) table.point(this.#hit)
      return
    }
    if (table) {
      this.#hit = table.hitAt(this.#spot)
      // The pointer stays on its floor, and goes up a stair with it.
      this.#height = this.#hit.point?.height ?? 0
      seen[2] = this.#height
    } else {
      const { x, y } = this.#stage.toScreen(this.#at)
      this.#hit = this.#stage.pick(x, y, true)
    }
    this.#seen = seen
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
